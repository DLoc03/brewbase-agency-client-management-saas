<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Lat 3 fix: editing a base-currency operating cost/template left
 * converted_amount at its old value when the form omitted it
 * (amount 150, converted still 100). Same-currency rows must have
 * converted_amount = amount by definition, so repair those rows.
 * Foreign-currency rows are untouched. Idempotent.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['operating_costs', 'operating_cost_templates'] as $table) {
            if (! Schema::hasTable($table)) {
                continue;
            }
            DB::table($table)
                ->join('agencies', 'agencies.id', '=', $table.'.agency_id')
                ->whereRaw('UPPER('.$table.'.currency) = UPPER(agencies.base_currency)')
                ->whereColumn($table.'.converted_amount', '!=', $table.'.amount')
                ->select($table.'.id', $table.'.amount')
                ->orderBy($table.'.id')
                ->chunk(500, function ($rows) use ($table) {
                    foreach ($rows as $row) {
                        DB::table($table)->where('id', $row->id)
                            ->update(['converted_amount' => $row->amount]);
                    }
                });
        }
    }

    public function down(): void
    {
        // Data repair; nothing to roll back.
    }
};
