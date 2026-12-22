<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * R3 backfill: the team lead is always a member. Teams created
 * before TeamController started ensuring that may have a lead who
 * is missing from team_user, so member lists/counts omitted them.
 * Insert the missing rows only; existing memberships are untouched.
 */
return new class extends Migration
{
    public function up(): void
    {
        $now = now();

        DB::table('teams')
            ->whereNotNull('lead_id')
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->chunkById(200, function ($teams) use ($now) {
                foreach ($teams as $team) {
                    $exists = DB::table('team_user')
                        ->where('team_id', $team->id)
                        ->where('user_id', $team->lead_id)
                        ->exists();

                    if (! $exists) {
                        DB::table('team_user')->insert([
                            'team_id' => $team->id,
                            'user_id' => $team->lead_id,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }
            });
    }

    public function down(): void
    {
        // Intentionally empty: the backfilled rows are
        // indistinguishable from memberships added by hand, and
        // removing them would break the lead-is-a-member rule the
        // application now enforces.
    }
};
