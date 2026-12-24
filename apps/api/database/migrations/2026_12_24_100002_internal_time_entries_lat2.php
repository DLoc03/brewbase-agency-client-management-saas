<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Lat 2 (BI-102, DEC-045): internal / non-project time entries.
 *
 * One table keeps one snapshot/capacity/BI source: `entry_type`
 * separates project time from internal time, `project_id` becomes
 * nullable (internal rows have no project/task and are never
 * billable), an internal row names a standard activity key or a
 * custom per-agency category, and may optionally link a client
 * and/or lead for sales analysis without becoming project cost.
 * `edit_reason` records why Owner/Admin corrected someone else's
 * internal entry. Resumable guards + short index names keep the
 * migration MySQL-safe (64-char identifier limit) and re-runnable.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('internal_activity_categories')) {
            Schema::create('internal_activity_categories', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->string('name', 100);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
                $table->unique(['agency_id', 'name'], 'iac_agency_name_unique');
                $table->index(['agency_id', 'is_active'], 'iac_agency_active_idx');
            });
        }

        $columns = [
            'entry_type' => fn (Blueprint $t) => $t->string('entry_type', 20)->default('project')->after('membership_id'),
            'internal_activity_key' => fn (Blueprint $t) => $t->string('internal_activity_key', 50)->nullable(),
            'internal_activity_category_id' => fn (Blueprint $t) => $t->foreignId('internal_activity_category_id')
                ->nullable()->constrained('internal_activity_categories')->nullOnDelete(),
            'client_id' => fn (Blueprint $t) => $t->foreignId('client_id')->nullable()->constrained()->nullOnDelete(),
            'lead_id' => fn (Blueprint $t) => $t->foreignId('lead_id')->nullable()->constrained()->nullOnDelete(),
            'edit_reason' => fn (Blueprint $t) => $t->string('edit_reason', 500)->nullable(),
        ];
        foreach ($columns as $name => $definition) {
            if (! Schema::hasColumn('time_entries', $name)) {
                Schema::table('time_entries', $definition);
            }
        }

        // Internal rows carry no project: project_id becomes
        // nullable, keeping the cascade delete for project rows.
        // MySQL needs the FK dropped before the column change;
        // SQLite rebuilds the table and keeps declared FKs.
        if (DB::connection()->getDriverName() === 'mysql') {
            $foreignKeys = collect(DB::select(
                'SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
                   AND REFERENCED_TABLE_NAME IS NOT NULL',
                ['time_entries', 'project_id']
            ))->pluck('CONSTRAINT_NAME');
            foreach ($foreignKeys as $foreignKey) {
                Schema::table('time_entries', fn (Blueprint $t) => $t->dropForeign($foreignKey));
            }
            Schema::table('time_entries', function (Blueprint $table) {
                $table->foreignId('project_id')->nullable()->change();
            });
            if ($foreignKeys->isNotEmpty()) {
                Schema::table('time_entries', function (Blueprint $table) {
                    $table->foreign('project_id')->references('id')->on('projects')->cascadeOnDelete();
                });
            }
        } else {
            Schema::table('time_entries', function (Blueprint $table) {
                $table->foreignId('project_id')->nullable()->change();
            });
        }

        $indexNames = collect(Schema::getIndexes('time_entries'))->pluck('name');
        if (! $indexNames->contains('te_agency_type_started_idx')) {
            Schema::table('time_entries', function (Blueprint $table) {
                $table->index(['agency_id', 'entry_type', 'started_at'], 'te_agency_type_started_idx');
            });
        }
    }

    public function down(): void
    {
        // Internal rows cannot survive a required project_id.
        DB::table('time_entries')->where('entry_type', 'internal')->delete();

        Schema::table('time_entries', function (Blueprint $table) {
            $table->dropIndex('te_agency_type_started_idx');
            $table->dropConstrainedForeignId('internal_activity_category_id');
            $table->dropConstrainedForeignId('client_id');
            $table->dropConstrainedForeignId('lead_id');
            $table->dropColumn(['entry_type', 'internal_activity_key', 'edit_reason']);
        });
        Schema::table('time_entries', function (Blueprint $table) {
            $table->foreignId('project_id')->nullable(false)->change();
        });
        Schema::dropIfExists('internal_activity_categories');
    }
};
