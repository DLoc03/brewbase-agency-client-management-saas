<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Time\GenerateDraftInvoiceRequest;
use App\Http\Resources\InvoiceResource;
use App\Models\Agency;
use App\Models\Invoice;
use App\Models\Project;
use App\Models\ProjectExpense;
use App\Models\TimeEntry;
use App\Support\Tenant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Time-to-Billing (BE-031, DEC-041 RC-4; docs/TIME_CONTRACT.md
 * section 9). From one project: preview the unbilled billable time
 * and pass-through expenses, then generate a draft invoice through
 * the existing Finance flow (permission `invoices.create` reused).
 *
 * Money rules (PO rulings): billed time counts exact minutes —
 * quantity is minutes/60 hours, unit_price the billable rate
 * snapshot, amount rounded half-up to 2 decimals. Entries without
 * a billable snapshot are surfaced separately and never priced by
 * guessing. Each pass-through expense is its own line at
 * converted_amount x (1 + markup_percent/100), base currency.
 * Marking happens in the same transaction under row locks, so two
 * concurrent generations cannot bill the same record twice.
 * Deleting the draft releases its records (invoice items are
 * deleted, the nullOnDelete FK clears the marker).
 */
class TimeToBillingController extends Controller
{
    /** Unbilled billable entries of the project, oldest first. */
    private function unbilledTime(Project $project): Collection
    {
        return TimeEntry::query()
            ->where('entry_type', TimeEntry::TYPE_PROJECT)
            ->where('project_id', $project->id)
            ->where('billable', true)
            ->whereNull('invoice_item_id')
            ->with(['membership.user', 'task'])
            ->orderBy('started_at')->orderBy('id')
            ->get();
    }

    /** Unbilled pass-through expenses of the project, oldest first. */
    private function unbilledExpenses(Project $project): Collection
    {
        return $project->expenses()
            ->where('kind', ProjectExpense::KIND_PASS_THROUGH)
            ->whereNull('invoice_item_id')
            ->orderBy('spent_on')->orderBy('id')
            ->get();
    }

    /** Exact-minutes amount for a group: minutes/60 x rate, half-up 2dp. */
    private function timeAmount(int $minutes, float $rate): float
    {
        return round($minutes / 60 * $rate, 2);
    }

    /** Pass-through line amount: converted x (1 + markup/100), half-up 2dp. */
    private function expenseAmount(ProjectExpense $expense): float
    {
        return round((float) $expense->converted_amount
            * (1 + (float) $expense->markup_percent / 100), 2);
    }

    private function money(float $value): string
    {
        return number_format(round($value, 2), 2, '.', '');
    }

    /**
     * Group priced entries by member + billable snapshot rate, the
     * invoice-line shape: one line per group.
     *
     * @return array<int, array{membership_id:int, member_name:?string,
     *     billable_rate:string, minutes:int, hours:string,
     *     amount:string, entry_ids:array<int,int>, entries:Collection}>
     */
    private function groupTime(Collection $entries): array
    {
        return $entries
            ->groupBy(fn (TimeEntry $e) => $e->membership_id.'|'.(string) $e->billable_rate_snapshot)
            ->map(function (Collection $group) {
                $first = $group->first();
                $minutes = (int) $group->sum('duration_minutes');
                $rate = (float) $first->billable_rate_snapshot;

                return [
                    'membership_id' => $first->membership_id,
                    'member_name' => $first->membership?->user?->name,
                    'billable_rate' => $this->money($rate),
                    'minutes' => $minutes,
                    'hours' => number_format(round($minutes / 60, 4), 4, '.', ''),
                    'amount' => $this->money($this->timeAmount($minutes, $rate)),
                    'entry_ids' => $group->pluck('id')->all(),
                    'entries' => $group,
                ];
            })
            ->values()
            ->all();
    }

    public function preview(Request $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $entries = $this->unbilledTime($project);
        [$priced, $missingRate] = $entries->partition(
            fn (TimeEntry $e) => $e->billable_rate_snapshot !== null);
        $groups = $this->groupTime($priced);
        $expenses = $this->unbilledExpenses($project);

        $timeTotal = array_sum(array_map(fn ($g) => (float) $g['amount'], $groups));
        $expenseTotal = $expenses->sum(fn (ProjectExpense $e) => $this->expenseAmount($e));

        return response()->json(['data' => [
            'project_id' => $project->id,
            'client' => [
                'id' => $project->client_id,
                'name' => $project->client?->name,
            ],
            'currency' => Agency::find(Tenant::id())?->base_currency,
            'time_groups' => array_map(fn ($g) => collect($g)->except('entries')->all()
                + ['entries' => $g['entries']->map(fn (TimeEntry $e) => [
                    'id' => $e->id,
                    'task_id' => $e->task_id,
                    'task_title' => $e->task?->title,
                    'started_at' => $e->started_at->toISOString(),
                    'duration_minutes' => $e->duration_minutes,
                ])->values()->all()], $groups),
            // No snapshot: surfaced, never priced by guessing. The
            // Owner sets a rate and re-records, or bills manually.
            'missing_rate_entries' => $missingRate->map(fn (TimeEntry $e) => [
                'id' => $e->id,
                'membership_id' => $e->membership_id,
                'member_name' => $e->membership?->user?->name,
                'task_id' => $e->task_id,
                'started_at' => $e->started_at->toISOString(),
                'duration_minutes' => $e->duration_minutes,
            ])->values()->all(),
            'expenses' => $expenses->map(fn (ProjectExpense $e) => [
                'id' => $e->id,
                'category' => $e->category,
                'description' => $e->description,
                'spent_on' => $e->spent_on->toDateString(),
                'converted_amount' => $this->money((float) $e->converted_amount),
                'markup_percent' => $this->money((float) $e->markup_percent),
                'billable_amount' => $this->money($this->expenseAmount($e)),
            ])->values()->all(),
            'totals' => [
                'time_amount' => $this->money($timeTotal),
                'expense_amount' => $this->money($expenseTotal),
                'total' => $this->money($timeTotal + $expenseTotal),
            ],
        ]]);
    }

    public function store(GenerateDraftInvoiceRequest $request, Project $project): JsonResponse
    {
        abort_unless($project->isVisibleTo($request->user()), 404);

        $data = $request->validated();
        $entryIds = $data['time_entry_ids'] ?? null;
        $expenseIds = $data['expense_ids'] ?? null;

        $invoice = DB::transaction(function () use ($request, $project, $data, $entryIds, $expenseIds) {
            // Lock the candidate rows first, then re-check eligibility
            // inside the transaction: a concurrent generation that
            // already billed a record makes this one fail cleanly
            // instead of double-billing.
            $entries = TimeEntry::query()
                ->where('project_id', $project->id)
                ->when($entryIds !== null, fn ($q) => $q->whereIn('id', $entryIds))
                ->when($entryIds === null, fn ($q) => $q
                    ->where('billable', true)
                    ->whereNull('invoice_item_id')
                    ->whereNotNull('billable_rate_snapshot'))
                ->with('membership.user')
                ->orderBy('started_at')->orderBy('id')
                ->lockForUpdate()
                ->get();

            if ($entryIds !== null) {
                $this->guardSelection($entries, $entryIds, 'time_entry_ids');
                if ($entries->contains(fn (TimeEntry $e) => $e->isInternal()
                    || ! $e->billable
                    || $e->invoice_item_id !== null)) {
                    throw new ApiException('BILLING_RECORD_NOT_ELIGIBLE', 422);
                }
                if ($entries->contains(fn (TimeEntry $e) => $e->billable_rate_snapshot === null)) {
                    throw new ApiException('BILLING_MISSING_RATE', 422);
                }
            }

            $expenses = $project->expenses()
                ->when($expenseIds !== null, fn ($q) => $q->whereIn('id', $expenseIds))
                ->when($expenseIds === null, fn ($q) => $q
                    ->where('kind', ProjectExpense::KIND_PASS_THROUGH)
                    ->whereNull('invoice_item_id'))
                ->orderBy('spent_on')->orderBy('id')
                ->lockForUpdate()
                ->get();

            if ($expenseIds !== null) {
                $this->guardSelection($expenses, $expenseIds, 'expense_ids');
                if ($expenses->contains(fn (ProjectExpense $e) => $e->kind !== ProjectExpense::KIND_PASS_THROUGH
                    || $e->invoice_item_id !== null)) {
                    throw new ApiException('BILLING_RECORD_NOT_ELIGIBLE', 422);
                }
            }

            if ($entries->isEmpty() && $expenses->isEmpty()) {
                throw new ApiException('BILLING_NOTHING_SELECTED', 422);
            }

            $issueDate = isset($data['issue_date'])
                ? Carbon::parse($data['issue_date']) : Carbon::today();

            $invoice = Invoice::create([
                'created_by' => $request->user()->id,
                'client_id' => $project->client_id,
                'project_id' => $project->id,
                'number' => Invoice::nextNumber(Tenant::id(), (int) $issueDate->format('Y')),
                'issue_date' => $issueDate->toDateString(),
                'due_date' => $data['due_date'] ?? null,
                'tax_rate' => $data['tax_rate'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);

            $sort = 0;
            foreach ($this->groupTime($entries) as $group) {
                $item = $invoice->items()->create([
                    'description' => $group['member_name']
                        ? "Time — {$group['member_name']}"
                        : 'Time',
                    'quantity' => round($group['minutes'] / 60, 4),
                    'unit_price' => (float) $group['billable_rate'],
                    'amount' => (float) $group['amount'],
                    'sort_order' => $sort++,
                ]);
                TimeEntry::query()->whereIn('id', $group['entry_ids'])
                    ->update(['invoice_item_id' => $item->id]);
            }

            foreach ($expenses as $expense) {
                $item = $invoice->items()->create([
                    'description' => "Pass-through — {$expense->description}",
                    'quantity' => 1,
                    'unit_price' => $this->expenseAmount($expense),
                    'amount' => $this->expenseAmount($expense),
                    'sort_order' => $sort++,
                ]);
                $expense->forceFill(['invoice_item_id' => $item->id])->save();
            }

            $invoice->recomputeTotals();
            $invoice->save();

            return $invoice;
        });

        $invoice = $invoice->newQuery()
            ->withSum('payments', 'amount')
            ->with(['client', 'project', 'items', 'payments.recorder', 'agency'])
            ->findOrFail($invoice->id);

        return InvoiceResource::make($invoice)->response()->setStatusCode(201);
    }

    /**
     * Every explicitly selected id must resolve inside this project
     * (tenant scope already applied): an id from another project or
     * agency is a cross-tenant reference, never silently dropped.
     */
    private function guardSelection(Collection $found, array $ids, string $field): void
    {
        $missing = array_values(array_diff($ids, $found->pluck('id')->all()));
        if ($missing !== []) {
            throw new ApiException('CROSS_TENANT_REFERENCE', 422, [
                'field' => $field,
                'ids' => $missing,
            ]);
        }
    }
}
