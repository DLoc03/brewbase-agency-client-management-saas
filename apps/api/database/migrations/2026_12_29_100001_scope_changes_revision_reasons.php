<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Khoi B (FIX-097, DEC-048): revision-reason classification and
 * scope changes — two related but distinct records.
 *
 * - approval_revision_classifications: append-only classification
 *   batches for changes_requested approval requests. One batch is
 *   one classification event (several rows sharing batch_id, exactly
 *   one is_primary); a revision appends a new batch whose rows point
 *   at the batch they supersede and carry the mandatory change
 *   reason. No row is ever edited or deleted, and requests without
 *   any row are "unclassified" (legacy data included) — never
 *   inferred.
 * - scope_changes: a standalone record on a project, optionally
 *   linked to an approval request. Hours / budget / deadline deltas
 *   are nullable: null means "this aspect does not change", 0 means
 *   "confirmed no change", negatives narrow the scope. Only agreed
 *   rows count into official totals; the project budget / estimate /
 *   due date fields themselves are never rewritten by a scope
 *   change. agreement_kind separates portal / off-portal / internal
 *   agreement inside the agreed status.
 * - scope_change_history: append-only transition + edit log.
 *
 * Additive and backwards compatible: no existing table is altered,
 * legacy rows keep working untouched. Resumable guards + short
 * index names keep the migration MySQL-safe and re-runnable.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('approval_revision_classifications')) {
            Schema::create('approval_revision_classifications', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->foreignId('approval_request_id')->constrained()
                    ->cascadeOnDelete();
                // One classification event = one batch of reason rows.
                $table->uuid('batch_id');
                $table->string('reason_code', 32);
                $table->boolean('is_primary')->default(false);
                $table->string('note', 1000)->nullable();
                $table->foreignId('classified_by')->nullable()
                    ->constrained('users')->nullOnDelete();
                $table->timestamp('classified_at');
                // Batch this event replaces (null on first classification).
                $table->uuid('supersedes_batch_id')->nullable();
                // Mandatory when superseding; null on first classification.
                $table->string('change_reason', 1000)->nullable();
                $table->timestamps();
                $table->index(['approval_request_id', 'classified_at'], 'arc_approval_classified_idx');
                $table->index(['agency_id', 'reason_code'], 'arc_agency_reason_idx');
                $table->index('batch_id', 'arc_batch_idx');
            });
        }

        if (! Schema::hasTable('scope_changes')) {
            Schema::create('scope_changes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->foreignId('project_id')->constrained()->cascadeOnDelete();
                $table->foreignId('approval_request_id')->nullable()
                    ->constrained()->nullOnDelete();
                // Rejected/cancelled proposals are re-proposed as a new
                // record linked to the old one, never edited back.
                $table->foreignId('supersedes_id')->nullable()
                    ->constrained('scope_changes')->nullOnDelete();
                $table->string('title');
                $table->text('description')->nullable();
                // client | agency — who proposed the change.
                $table->string('origin', 16)->default('agency');
                $table->string('reason', 1000)->nullable();
                // Internal-only note: never shown on the Portal.
                $table->string('internal_note', 1000)->nullable();
                // Nullable deltas: null = aspect unchanged, 0 =
                // confirmed no change, negative = scope narrowed.
                $table->integer('estimated_minutes_delta')->nullable();
                $table->decimal('budget_delta', 15, 2)->nullable();
                $table->integer('due_date_delta_days')->nullable();
                $table->date('new_due_date')->nullable();
                // draft | pending_client | agreed | rejected | cancelled
                $table->string('status', 24)->default('draft');
                // portal | off_portal | internal — how an agreed row
                // was agreed; null until agreed.
                $table->string('agreement_kind', 16)->nullable();
                $table->foreignId('proposed_by')->nullable()
                    ->constrained('users')->nullOnDelete();
                $table->foreignId('sent_by')->nullable()
                    ->constrained('users')->nullOnDelete();
                $table->timestamp('sent_at')->nullable();
                $table->foreignId('responded_by')->nullable()
                    ->constrained('users')->nullOnDelete();
                $table->timestamp('responded_at')->nullable();
                // Client rejection note (mandatory on reject).
                $table->string('response_note', 1000)->nullable();
                // Off-Portal agreement source (email, meeting, ...).
                $table->string('confirmation_source', 1000)->nullable();
                $table->foreignId('confirmed_by')->nullable()
                    ->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->softDeletes();
                $table->index(['agency_id', 'project_id', 'status'], 'sc_agency_project_status_idx');
                $table->index(['project_id', 'created_at'], 'sc_project_created_idx');
            });
        }

        if (! Schema::hasTable('scope_change_history')) {
            Schema::create('scope_change_history', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->foreignId('scope_change_id')->constrained()
                    ->cascadeOnDelete();
                // created | updated | sent | agreed | rejected |
                // cancelled | agreed_internal | agreed_off_portal
                $table->string('action', 32);
                $table->string('from_status', 24)->nullable();
                $table->string('to_status', 24)->nullable();
                // Changed fields with old/new values on edits.
                $table->json('changes')->nullable();
                $table->string('note', 1000)->nullable();
                $table->foreignId('actor_id')->nullable()
                    ->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->index(['scope_change_id', 'created_at'], 'sch_change_created_idx');
                $table->index(['agency_id', 'created_at'], 'sch_agency_created_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('scope_change_history');
        Schema::dropIfExists('scope_changes');
        Schema::dropIfExists('approval_revision_classifications');
    }
};
