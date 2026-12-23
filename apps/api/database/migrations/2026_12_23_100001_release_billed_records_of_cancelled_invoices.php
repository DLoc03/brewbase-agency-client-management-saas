<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Data repair for the cancel flow: before 2026-12-23, cancelling a
 * sent invoice removed its revenue from every metric but left the
 * linked time entries / pass-through expenses stamped as billed, so
 * they could never be invoiced again and profitability kept showing
 * them as billed. InvoiceController::cancel() now releases the link;
 * this backfill releases records already stuck on cancelled
 * invoices. The cancelled invoices and their line items stay as the
 * audit trail — only the billed link is cleared.
 *
 * Raw DB::table() across tenants is intentional here: a migration
 * has no tenant context, and the cancelled-invoice condition is the
 * safety filter for every agency alike (DEC-018 bypass rule).
 */
return new class extends Migration
{
    public function up(): void
    {
        $cancelledItemIds = DB::table('invoice_items')
            ->join('invoices', 'invoices.id', '=', 'invoice_items.invoice_id')
            ->where('invoices.status', 'cancelled')
            ->pluck('invoice_items.id');

        if ($cancelledItemIds->isEmpty()) {
            return;
        }

        DB::table('time_entries')
            ->whereIn('invoice_item_id', $cancelledItemIds)
            ->update(['invoice_item_id' => null]);

        DB::table('project_expenses')
            ->whereIn('invoice_item_id', $cancelledItemIds)
            ->update(['invoice_item_id' => null]);
    }

    public function down(): void
    {
        // Intentionally empty: which records were released is not
        // recoverable, and re-locking them to cancelled invoices
        // would restore the defect this migration repairs.
    }
};
