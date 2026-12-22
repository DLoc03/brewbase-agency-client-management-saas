<?php

namespace App\Support;

use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\ProjectExpense;
use Illuminate\Support\Collection;

/**
 * Pass-through amounts billed on invoices (R4 fix, 2026-12-22).
 *
 * The link runs expense -> invoice line (`project_expenses.
 * invoice_item_id`, stamped by TimeToBillingController when the
 * draft is generated); invoice_items carry no expense reference of
 * their own. Only lines reached through that link are treated as
 * pass-through: a hand-written invoice line that merely looks like
 * a pass-through charge is ordinary revenue, never inferred.
 *
 * Two views of the same billed lines, both on the subtotal basis
 * (before invoice tax):
 * - principal: Σ converted_amount of the linked pass-through
 *   expenses — the recoverable money that is not income.
 * - line total: Σ amount of the linked lines — principal + markup
 *   as actually billed.
 * grossShare() scales a subtotal-basis amount to the invoice-total
 * basis so it can be subtracted from `invoices.total` (which
 * includes tax) on a like-for-like basis.
 */
class PassThroughBilling
{
    /** @return array<int, float> invoice id => billed pass-through principal */
    public static function principalByInvoice(Collection $invoices): array
    {
        $itemToInvoice = self::itemToInvoice($invoices);
        if ($itemToInvoice === []) {
            return [];
        }

        $principal = [];
        // ProjectExpense carries the BelongsToAgency scope, so this
        // stays inside the active tenant; the item ids themselves
        // come from invoices already resolved in tenant scope.
        $expenses = ProjectExpense::query()
            ->where('kind', ProjectExpense::KIND_PASS_THROUGH)
            ->whereIn('invoice_item_id', array_keys($itemToInvoice))
            ->get(['invoice_item_id', 'converted_amount']);
        foreach ($expenses as $expense) {
            $invoiceId = $itemToInvoice[$expense->invoice_item_id];
            $principal[$invoiceId] = ($principal[$invoiceId] ?? 0.0)
                + (float) $expense->converted_amount;
        }

        return $principal;
    }

    /** @return array<int, float> invoice id => billed pass-through line total */
    public static function lineTotalByInvoice(Collection $invoices): array
    {
        $itemToInvoice = self::itemToInvoice($invoices);
        if ($itemToInvoice === []) {
            return [];
        }

        $linkedItemIds = ProjectExpense::query()
            ->where('kind', ProjectExpense::KIND_PASS_THROUGH)
            ->whereIn('invoice_item_id', array_keys($itemToInvoice))
            ->pluck('invoice_item_id')
            ->unique();

        $lineTotal = [];
        $items = InvoiceItem::query()
            ->whereIn('id', $linkedItemIds)
            ->get(['id', 'amount']);
        foreach ($items as $item) {
            $invoiceId = $itemToInvoice[$item->id];
            $lineTotal[$invoiceId] = ($lineTotal[$invoiceId] ?? 0.0)
                + (float) $item->amount;
        }

        return $lineTotal;
    }

    /**
     * Scale a subtotal-basis amount to this invoice's total basis
     * (tax included). Invoices without a subtotal (legacy/manual
     * rows) keep the amount as-is.
     */
    public static function grossShare(Invoice $invoice, float $subtotalAmount): float
    {
        $subtotal = (float) $invoice->subtotal;
        if ($subtotal <= 0.0) {
            return $subtotalAmount;
        }

        return $subtotalAmount * (float) $invoice->total / $subtotal;
    }

    /** @return array<int, int> invoice item id => invoice id */
    private static function itemToInvoice(Collection $invoices): array
    {
        if ($invoices->isEmpty()) {
            return [];
        }

        // InvoiceItem has no agency scope of its own; tenancy is
        // inherited from the parent invoices, which the caller
        // resolved inside the active tenant.
        return InvoiceItem::query()
            ->whereIn('invoice_id', $invoices->pluck('id'))
            ->pluck('invoice_id', 'id')
            ->map(fn ($invoiceId) => (int) $invoiceId)
            ->all();
    }
}
