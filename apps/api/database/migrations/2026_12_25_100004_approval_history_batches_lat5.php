<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Lat 5 (BI-105, DEC-045): approval due-date history and delivery
 * batches, so BI-3 measures on-time against the original and the
 * final deadline separately and revision rounds by batch.
 *
 * - delivery_batches: one hand-over send to the client. An
 *   approval request belongs to one batch; sending without picking
 *   a batch auto-creates one (settled default Q6), so every new
 *   request carries a batch. Batch status is derived at read time
 *   from its requests (all approved = completed; any
 *   changes-requested = not completed), never stored.
 * - approval_due_date_changes: one row per deadline move with the
 *   old date, the new date, an optional reason and who moved it.
 *   An extension is a move to a later date (new > old, old set);
 *   setting the first date or clearing one is a change, not an
 *   extension.
 * - approval_requests gains delivery_batch_id, original_due_date
 *   (the deadline at creation, may be null) and
 *   due_history_tracked_at. Rows created before this migration keep
 *   all three null: their original deadline and batch are unknown
 *   and BI-3 reports them as not measurable instead of inventing
 *   history. due_history_tracked_at separates "tracked, no original
 *   deadline" from "legacy, unknown".
 *
 * Resumable guards + short index names keep the migration
 * MySQL-safe (64-char identifier limit) and re-runnable.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('delivery_batches')) {
            Schema::create('delivery_batches', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->foreignId('project_id')->constrained()->cascadeOnDelete();
                $table->string('title')->nullable();
                $table->foreignId('created_by')->nullable()
                    ->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->index(['agency_id', 'project_id', 'created_at'], 'db_agency_project_created_idx');
            });
        }

        if (! Schema::hasTable('approval_due_date_changes')) {
            Schema::create('approval_due_date_changes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->foreignId('approval_request_id')->constrained()
                    ->cascadeOnDelete();
                $table->date('old_due_date')->nullable();
                $table->date('new_due_date')->nullable();
                $table->string('reason', 1000)->nullable();
                $table->foreignId('changed_by')->nullable()
                    ->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->index(['approval_request_id', 'created_at'], 'adc_approval_created_idx');
                $table->index(['agency_id', 'created_at'], 'adc_agency_created_idx');
            });
        }

        if (! Schema::hasColumn('approval_requests', 'delivery_batch_id')) {
            Schema::table('approval_requests', function (Blueprint $table) {
                $table->foreignId('delivery_batch_id')->nullable()
                    ->constrained('delivery_batches')->nullOnDelete();
            });
        }
        if (! Schema::hasColumn('approval_requests', 'original_due_date')) {
            Schema::table('approval_requests', function (Blueprint $table) {
                $table->date('original_due_date')->nullable();
            });
        }
        if (! Schema::hasColumn('approval_requests', 'due_history_tracked_at')) {
            Schema::table('approval_requests', function (Blueprint $table) {
                $table->timestamp('due_history_tracked_at')->nullable();
            });
        }
        if (! $this->hasIndex('approval_requests', 'ar_batch_idx')) {
            Schema::table('approval_requests', function (Blueprint $table) {
                $table->index('delivery_batch_id', 'ar_batch_idx');
            });
        }
    }

    /** Index existence on MySQL and SQLite (tests) alike. */
    private function hasIndex(string $table, string $index): bool
    {
        if (DB::connection()->getDriverName() === 'sqlite') {
            $rows = DB::select(
                "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND name = ?",
                [$table, $index]
            );

            return $rows !== [];
        }
        $rows = DB::select(
            'SELECT INDEX_NAME AS name FROM INFORMATION_SCHEMA.STATISTICS '
            .'WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?',
            [$table, $index]
        );

        return $rows !== [];
    }

    public function down(): void
    {
        if (Schema::hasColumn('approval_requests', 'delivery_batch_id')) {
            Schema::table('approval_requests', function (Blueprint $table) {
                $table->dropConstrainedForeignId('delivery_batch_id');
            });
        }
        foreach (['original_due_date', 'due_history_tracked_at'] as $column) {
            if (Schema::hasColumn('approval_requests', $column)) {
                Schema::table('approval_requests', function (Blueprint $table) use ($column) {
                    $table->dropColumn($column);
                });
            }
        }
        Schema::dropIfExists('approval_due_date_changes');
        Schema::dropIfExists('delivery_batches');
    }
};
