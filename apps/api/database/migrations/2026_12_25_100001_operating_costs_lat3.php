<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Lat 3 (BI-103, DEC-045): agency operating costs.
 *
 * Two tables: recurring templates (monthly/quarterly) and the real
 * per-period records generated from them (or entered one-off).
 * Editing or cancelling one period's record never rewrites other
 * periods or the template; editing a template only affects records
 * generated afterwards. Records are cancelled (status), never
 * hard-deleted by the API, so a cancelled occurrence is not
 * regenerated. Operating costs are never allocated to projects —
 * they only reduce the operating-profit layer.
 *
 * Resumable guards + short index names keep the migration
 * MySQL-safe (64-char identifier limit) and re-runnable.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('operating_cost_templates')) {
            Schema::create('operating_cost_templates', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->string('category', 30);
                $table->string('name', 150);
                $table->decimal('amount', 15, 2);
                $table->string('currency', 3);
                $table->decimal('converted_amount', 15, 2);
                $table->string('frequency', 20); // monthly | quarterly
                $table->date('starts_on');
                $table->date('ends_on')->nullable();
                $table->boolean('includes_staff_cost')->default(false);
                $table->string('notes', 1000)->nullable();
                $table->boolean('is_active')->default(true);
                $table->foreignId('membership_id')->nullable()->constrained()->nullOnDelete();
                $table->timestamps();
                $table->index(['agency_id', 'is_active'], 'oct_agency_active_idx');
            });
        }

        if (! Schema::hasTable('operating_costs')) {
            Schema::create('operating_costs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->foreignId('template_id')->nullable()
                    ->constrained('operating_cost_templates')->nullOnDelete();
                $table->string('category', 30);
                $table->string('name', 150);
                $table->decimal('amount', 15, 2);
                $table->string('currency', 3);
                $table->decimal('converted_amount', 15, 2);
                $table->date('period_start');
                $table->date('period_end');
                $table->date('spent_on');
                $table->string('status', 20)->default('active'); // active | cancelled
                $table->boolean('includes_staff_cost')->default(false);
                $table->string('notes', 1000)->nullable();
                $table->foreignId('membership_id')->nullable()->constrained()->nullOnDelete();
                $table->timestamps();
                $table->softDeletes();
                // One real record per template occurrence; a cancelled
                // row keeps occupying its slot so generation is
                // idempotent and never resurrects a cancelled period.
                $table->unique(['template_id', 'period_start'], 'oc_template_period_unique');
                $table->index(['agency_id', 'status', 'spent_on'], 'oc_agency_status_spent_idx');
                $table->index(['agency_id', 'category', 'spent_on'], 'oc_agency_cat_spent_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('operating_costs');
        Schema::dropIfExists('operating_cost_templates');
    }
};
