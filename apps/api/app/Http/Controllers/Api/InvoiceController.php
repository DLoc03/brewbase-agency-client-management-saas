<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\StoreInvoiceRequest;
use App\Http\Requests\Finance\UpdateInvoiceRequest;
use App\Http\Resources\InvoiceResource;
use App\Models\Agency;
use App\Models\Invoice;
use App\Support\InvoicePdf;
use App\Support\Notifier;
use App\Models\Project;
use App\Models\ProjectExpense;
use App\Models\TimeEntry;
use App\Support\Tenant;
use App\Support\UnbilledRecords;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Finance & Billing (docs/FINANCE_CONTRACT.md, DEC-019). Permissions
 * are enforced by route middleware; tenancy by the BelongsToAgency
 * scope (cross-agency ids resolve to 404, cross-agency references in
 * the payload to 422 — see the Finance form requests).
 */
class InvoiceController extends Controller
{
    /** Current date in the workspace timezone (Overdue derivation). */
    private function workspaceToday(): string
    {
        $timezone = Agency::find(Tenant::id())?->timezone ?: config('app.timezone');

        return Carbon::now($timezone)->toDateString();
    }

    /** Reload an invoice the way show() returns it. */
    private function present(Invoice $invoice): Invoice
    {
        return $invoice->newQuery()
            ->withSum('payments', 'amount')
            ->with(['client', 'project', 'items', 'payments.recorder', 'agency'])
            ->findOrFail($invoice->id);
    }

    /** Replace all line items; amounts are stored (qty x price, rounded). */
    private function syncItems(Invoice $invoice, array $items): void
    {
        $invoice->items()->delete();

        foreach (array_values($items) as $index => $item) {
            $invoice->items()->create([
                'description' => $item['description'],
                'quantity' => $item['quantity'],
                'unit_price' => $item['unit_price'],
                'amount' => round((float) $item['quantity'] * (float) $item['unit_price'], 2),
                'sort_order' => $index,
            ]);
        }
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $invoices = Invoice::query()
            ->with(['client', 'project', 'agency'])
            ->withSum('payments', 'amount')
            ->when($request->filled('client_id'), fn ($q) => $q->where('client_id', $request->integer('client_id')))
            ->when($request->filled('project_id'), fn ($q) => $q->where('project_id', $request->integer('project_id')))
            ->when($request->filled('status'), function ($q) use ($request) {
                $status = $request->string('status')->toString();
                if ($status === Invoice::STATUS_OVERDUE) {
                    // Derived status (contract 4.3) — the shared
                    // scope on the Invoice model (BE-020).
                    $q->whereDerivedOverdue($this->workspaceToday());
                } else {
                    $q->where('status', $status);
                }
            })
            ->when($request->filled('q'), function ($q) use ($request) {
                $term = '%'.$request->string('q').'%';
                $q->where(fn ($w) => $w->where('number', 'like', $term)
                    ->orWhereHas('client', fn ($c) => $c->where('name', 'like', $term)));
            })
            ->latest()
            ->paginate(min($request->integer('per_page', 15), 100));

        return InvoiceResource::collection($invoices);
    }

    public function store(StoreInvoiceRequest $request): JsonResponse
    {
        $data = $request->validated();

        $invoice = DB::transaction(function () use ($data, $request) {
            $issueDate = isset($data['issue_date']) ? Carbon::parse($data['issue_date']) : Carbon::today();

            $invoice = Invoice::create([
                // Recorded for the BE-009 notification recipient rule
                // (invoice events go to the invoice's creator).
                'created_by' => $request->user()->id,
                'client_id' => $data['client_id'],
                'project_id' => $data['project_id'] ?? null,
                // Assigned at creation and immutable (contract 4.1).
                'number' => Invoice::nextNumber(Tenant::id(), (int) $issueDate->format('Y')),
                'issue_date' => $issueDate->toDateString(),
                'due_date' => $data['due_date'] ?? null,
                'tax_rate' => $data['tax_rate'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);

            $this->syncItems($invoice, $data['items'] ?? []);
            $invoice->recomputeTotals();
            $invoice->save();

            return $invoice;
        });

        return InvoiceResource::make($this->present($invoice))
            ->additional(['meta' => ['unbilled_records' => $this->unbilledWarning($invoice)]])
            ->response()->setStatusCode(201);
    }

    public function show(Invoice $invoice): JsonResponse
    {
        return InvoiceResource::make($this->present($invoice))
            ->additional(['meta' => ['unbilled_records' => $this->unbilledWarning($invoice)]])
            ->response();
    }

    /**
     * P0 guard (docs/METRIC_DICTIONARY.md): a hand-written invoice
     * does not claim the project's billable time/expenses, so any
     * record still unlinked to an invoice line can be billed again
     * later. Report that remainder on create/show instead of
     * inferring a link the data does not prove. Null when the
     * invoice has no project or nothing is left unlinked.
     */
    private function unbilledWarning(Invoice $invoice): ?array
    {
        if ($invoice->project_id === null) {
            return null;
        }
        $project = Project::query()->find($invoice->project_id);
        if ($project === null) {
            return null;
        }
        $unbilled = UnbilledRecords::forProject($project);

        return $unbilled['has_unbilled'] ? $unbilled : null;
    }

    public function update(UpdateInvoiceRequest $request, Invoice $invoice): InvoiceResource
    {
        // Line items and figures are locked from Sent on (contract 4.2).
        if ($invoice->status !== Invoice::STATUS_DRAFT) {
            throw new ApiException('INVOICE_NOT_EDITABLE', 422);
        }

        $data = $request->validated();

        DB::transaction(function () use ($invoice, $data, $request) {
            $invoice->fill(collect($data)->except('items')->all());

            if ($request->has('items')) {
                $this->syncItems($invoice, $data['items'] ?? []);
            }
            if ($request->has('items') || $request->has('tax_rate')) {
                $invoice->recomputeTotals();
            }

            $invoice->save();
        });

        return InvoiceResource::make($this->present($invoice));
    }

    public function destroy(Invoice $invoice): Response
    {
        // Only a Draft can be deleted (contract 4.3); the route's
        // invoices.delete permission is Owner-only.
        if ($invoice->status !== Invoice::STATUS_DRAFT) {
            throw new ApiException('CANNOT_DELETE_INVOICE', 422);
        }

        // Deleting the draft deletes its line items first: the
        // nullOnDelete FK on time_entries/project_expenses then
        // releases any billed records back to unbilled (BE-031,
        // DEC-041 RC-4). Cancelling a sent invoice releases them
        // the same way (see cancel()).
        DB::transaction(function () use ($invoice) {
            $invoice->items()->delete();
            $invoice->delete();
        });

        return response()->noContent();
    }

    public function send(Invoice $invoice): InvoiceResource
    {
        if ($invoice->status !== Invoice::STATUS_DRAFT) {
            throw new ApiException('INVOICE_NOT_EDITABLE', 422);
        }
        if ($invoice->items()->count() === 0) {
            throw new ApiException('INVOICE_EMPTY', 422);
        }

        $invoice->forceFill(['status' => Invoice::STATUS_SENT, 'sent_at' => now()])->save();

        // BE-009 (docs/WORKFLOW_CONTRACT.md section 4): the invoice
        // creator hears about the Draft -> Sent transition.
        Notifier::notify($invoice->created_by, Notifier::TYPE_INVOICE_STATUS_CHANGED, [
            'invoice_id' => $invoice->id,
            'invoice_number' => $invoice->number,
            'from_status' => Invoice::STATUS_DRAFT,
            'to_status' => Invoice::STATUS_SENT,
            'actor_name' => request()->user()?->name,
        ], actorId: request()->user()?->id);

        return InvoiceResource::make($this->present($invoice));
    }

    public function cancel(Invoice $invoice): InvoiceResource
    {
        // Only a Sent invoice with no payments can be cancelled; Paid
        // can never be cancelled (no refunds in the MVP, contract 4.3).
        if ($invoice->status !== Invoice::STATUS_SENT || $invoice->payments()->exists()) {
            throw new ApiException('CANNOT_CANCEL_INVOICE', 422);
        }

        DB::transaction(function () use ($invoice) {
            $invoice->forceFill(['status' => Invoice::STATUS_CANCELLED])->save();

            // A cancelled invoice bills nothing: release the linked
            // time entries / pass-through expenses back to unbilled
            // so they can be invoiced again, exactly like deleting
            // a draft. The invoice and its line items stay as the
            // audit trail; only the billed link is cleared. Without
            // this, revenue dropped out of every metric while the
            // records stayed locked as billed forever (found in
            // Lát 0 acceptance, 2026-12-23).
            $itemIds = $invoice->items()->pluck('id');
            TimeEntry::query()->whereIn('invoice_item_id', $itemIds)
                ->update(['invoice_item_id' => null]);
            ProjectExpense::query()->whereIn('invoice_item_id', $itemIds)
                ->update(['invoice_item_id' => null]);
        });

        // BE-009 (docs/WORKFLOW_CONTRACT.md section 4): the invoice
        // creator hears about the Sent -> Cancelled transition.
        Notifier::notify($invoice->created_by, Notifier::TYPE_INVOICE_STATUS_CHANGED, [
            'invoice_id' => $invoice->id,
            'invoice_number' => $invoice->number,
            'from_status' => Invoice::STATUS_SENT,
            'to_status' => Invoice::STATUS_CANCELLED,
            'actor_name' => request()->user()?->name,
        ], actorId: request()->user()?->id);

        return InvoiceResource::make($this->present($invoice));
    }

    public function pdf(Invoice $invoice): Response
    {
        // The rendering itself lives in the shared builder (DEC-036
        // D1) so the staff and Portal downloads never drift apart.
        return InvoicePdf::download($invoice);
    }
}
