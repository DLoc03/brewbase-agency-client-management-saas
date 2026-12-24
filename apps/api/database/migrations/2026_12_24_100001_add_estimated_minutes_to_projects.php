<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Lat 1 (BI-101, DEC-045): project-level estimated/committed hours
 * plus its change history. Existing projects keep NULL — missing
 * estimate is reported as missing, never as zero. Resumable guards
 * and short explicit index names keep the migration MySQL-safe
 * (64-char identifier limit) and re-runnable after a partial run.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('projects', 'estimated_minutes')) {
            Schema::table('projects', function (Blueprint $table) {
                $table->unsignedInteger('estimated_minutes')->nullable()->after('budget');
            });
        }

        if (! Schema::hasTable('project_estimate_history')) {
            Schema::create('project_estimate_history', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->foreignId('project_id')->constrained()->cascadeOnDelete();
                $table->unsignedInteger('old_minutes')->nullable();
                $table->unsignedInteger('new_minutes')->nullable();
                $table->string('reason', 500)->nullable();
                $table->foreignId('changed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('changed_by_name')->nullable();
                $table->timestamps();
                $table->index(['agency_id', 'project_id'], 'peh_agency_project_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('project_estimate_history');
        if (Schema::hasColumn('projects', 'estimated_minutes')) {
            Schema::table('projects', function (Blueprint $table) {
                $table->dropColumn('estimated_minutes');
            });
        }
    }
};
