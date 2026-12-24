<?php

namespace App\Support;

/**
 * Standard internal-activity catalogue (Lat 2, BI-102, DEC-045).
 * Keys are stable machine codes stored on time entries; the FE
 * translates them (Time.internalActivities.*). Agencies may add
 * custom categories (internal_activity_categories) beside these.
 */
class InternalActivities
{
    public const KEYS = [
        'sales',
        'client_care',
        'accounting',
        'administration',
        'training',
        'internal_meeting',
        'support',
        'other',
    ];
}
