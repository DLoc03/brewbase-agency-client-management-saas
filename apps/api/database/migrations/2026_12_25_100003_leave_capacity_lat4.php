<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Lat 4 (BI-104, DEC-045): real capacity from work schedules,
 * holidays and leave.
 *
 * Three tables:
 * - work_schedules: one agency default (membership_id null,
 *   membership_key 0) plus optional per-member overrides that
 *   replace the default entirely. weekday_minutes maps ISO
 *   weekday 1 (Mon) .. 7 (Sun) to scheduled minutes.
 * - holidays: agency-wide days off; minutes_per_day null means
 *   the whole scheduled day. Cancelled rows stay for audit and
 *   never deduct.
 * - leave_records: annual leave, unpaid leave and make-up work
 *   per membership. Recording is open to the member; only
 *   confirmed records move capacity (Owner/Admin confirm).
 *   minutes_per_day null on leave means the whole scheduled day;
 *   make-up work always carries explicit minutes.
 *
 * Backfill keeps existing numbers identical on day one: every
 * agency gets a Mon-Fri 8h default (the old 40h week), and a
 * member whose weekly_capacity_minutes differs from 2400 gets an
 * override spreading that total over Mon-Fri.
 *
 * Resumable guards + short index names keep the migration
 * MySQL-safe (64-char identifier limit) and re-runnable.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('work_schedules')) {
            Schema::create('work_schedules', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                // Null = agency default. membership_key mirrors the
                // id (0 for the default) so the unique index also
                // covers the default row, like memberships.client_key.
                $table->foreignId('membership_id')->nullable()
                    ->constrained()->cascadeOnDelete();
                $table->unsignedBigInteger('membership_key')->default(0);
                $table->json('weekday_minutes');
                $table->foreignId('created_by_membership_id')->nullable()
                    ->constrained('memberships')->nullOnDelete();
                $table->timestamps();
                $table->unique(['agency_id', 'membership_key'], 'ws_agency_member_unique');
            });
        }

        if (! Schema::hasTable('holidays')) {
            Schema::create('holidays', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->string('name', 150);
                $table->date('starts_on');
                $table->date('ends_on');
                // Null = the whole scheduled day is off.
                $table->unsignedInteger('minutes_per_day')->nullable();
                $table->string('status', 20)->default('active'); // active | cancelled
                $table->string('notes', 1000)->nullable();
                $table->foreignId('created_by_membership_id')->nullable()
                    ->constrained('memberships')->nullOnDelete();
                $table->timestamps();
                $table->index(['agency_id', 'status', 'starts_on'], 'hol_agency_status_start_idx');
            });
        }

        if (! Schema::hasTable('leave_records')) {
            Schema::create('leave_records', function (Blueprint $table) {
                $table->id();
                $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
                $table->foreignId('membership_id')->constrained()->cascadeOnDelete();
                // annual_leave | unpaid_leave | makeup_work
                $table->string('type', 30);
                $table->date('starts_on');
                $table->date('ends_on');
                // Null on leave = whole scheduled day; make-up
                // work requires explicit minutes (API-enforced).
                $table->unsignedInteger('minutes_per_day')->nullable();
                // pending | confirmed | rejected | cancelled
                $table->string('status', 20)->default('pending');
                $table->string('notes', 1000)->nullable();
                $table->foreignId('created_by_membership_id')->nullable()
                    ->constrained('memberships')->nullOnDelete();
                $table->foreignId('confirmed_by_membership_id')->nullable()
                    ->constrained('memberships')->nullOnDelete();
                $table->timestamp('confirmed_at')->nullable();
                $table->timestamps();
                $table->index(['agency_id', 'membership_id', 'starts_on'], 'lr_agency_member_start_idx');
                $table->index(['agency_id', 'status', 'starts_on'], 'lr_agency_status_start_idx');
            });
        }

        $this->backfillSchedules();
    }

    /**
     * Idempotent: only agencies/members without a schedule row yet
     * receive one, so re-running after a partial failure is safe
     * and later edits are never overwritten.
     */
    private function backfillSchedules(): void
    {
        $now = now();
        $defaultWeek = json_encode([1 => 480, 2 => 480, 3 => 480, 4 => 480, 5 => 480, 6 => 0, 7 => 0]);

        $agencyIds = DB::table('agencies')->pluck('id');
        foreach ($agencyIds as $agencyId) {
            $exists = DB::table('work_schedules')
                ->where('agency_id', $agencyId)->where('membership_key', 0)->exists();
            if (! $exists) {
                DB::table('work_schedules')->insert([
                    'agency_id' => $agencyId,
                    'membership_id' => null,
                    'membership_key' => 0,
                    'weekday_minutes' => $defaultWeek,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // Members with a non-default weekly capacity keep exactly
        // that total, spread over Mon-Fri (remainder on Monday).
        $members = DB::table('memberships')
            ->where('kind', 'staff')
            ->where('weekly_capacity_minutes', '!=', 2400)
            ->whereNull('deleted_at')
            ->get(['id', 'agency_id', 'weekly_capacity_minutes']);
        foreach ($members as $member) {
            $exists = DB::table('work_schedules')
                ->where('agency_id', $member->agency_id)
                ->where('membership_key', $member->id)->exists();
            if ($exists) {
                continue;
            }
            $total = (int) $member->weekly_capacity_minutes;
            $perDay = intdiv($total, 5);
            $week = [1 => $perDay + ($total - $perDay * 5), 2 => $perDay,
                3 => $perDay, 4 => $perDay, 5 => $perDay, 6 => 0, 7 => 0];
            DB::table('work_schedules')->insert([
                'agency_id' => $member->agency_id,
                'membership_id' => $member->id,
                'membership_key' => $member->id,
                'weekday_minutes' => json_encode($week),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('leave_records');
        Schema::dropIfExists('holidays');
        Schema::dropIfExists('work_schedules');
    }
};
