<?php

namespace App\Support;

use App\Exceptions\ApiException;
use App\Models\Agency;
use App\Models\Invoice;
use App\Models\ProjectExpense;
use App\Models\TimeEntry;

/**
 * Changing an agency's base_currency only relabels amounts — every
 * stored figure keeps its number and silently changes meaning. Once
 * the agency has financial history priced in the current currency,
 * the change is refused (422 BASE_CURRENCY_LOCKED) instead of
 * rewriting history's label:
 *
 * - invoices (their totals/payments carry no currency of their own);
 * - project expenses (converted_amount is in the base currency);
 * - time entries with a rate snapshot (cost/billable snapshots are
 *   in the base currency). Hours without a snapshot carry no amount
 *   yet, so they do not lock the currency.
 *
 * Soft-deleted invoices/expenses still count: the rows remain as
 * financial history. Resubmitting the current currency is always
 * allowed, so settings forms that always send the field can still
 * edit the agency's name/timezone. Shared by Workspace Settings and
 * the Platform Console agency edit — the two write paths for
 * base_currency.
 */
class BaseCurrencyGuard
{
    public static function guard(Agency $agency, ?string $newCurrency): void
    {
        if ($newCurrency === null
            || strtoupper($newCurrency) === strtoupper((string) $agency->base_currency)) {
            return;
        }

        if (self::hasFinancialHistory($agency->id)) {
            throw new ApiException('BASE_CURRENCY_LOCKED', 422, ['field' => 'base_currency']);
        }
    }

    public static function hasFinancialHistory(int $agencyId): bool
    {
        // Bypass reason: the Platform Console edits an agency across
        // the tenant boundary with no tenant context, while Workspace
        // Settings runs inside that agency's context. Every query
        // below drops the agency global scope and instead pins an
        // explicit agency_id filter for exactly this agency.
        $invoices = Invoice::withoutGlobalScope('agency')
            ->withTrashed()
            ->where('agency_id', $agencyId)
            ->exists();

        if ($invoices) {
            return true;
        }

        $expenses = ProjectExpense::withoutGlobalScope('agency')
            ->withTrashed()
            ->where('agency_id', $agencyId)
            ->exists();

        if ($expenses) {
            return true;
        }

        return TimeEntry::withoutGlobalScope('agency')
            ->where('agency_id', $agencyId)
            ->where(fn ($q) => $q
                ->whereNotNull('cost_rate_snapshot')
                ->orWhereNotNull('billable_rate_snapshot'))
            ->exists();
    }
}
