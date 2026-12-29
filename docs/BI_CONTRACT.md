# BI CONTRACT — Hướng 3 BI, BI-1 Profitability & Cash Flow (BE-040, DEC-044)

Status: APPROVED (DEC-044, 2026-12-16; Chủ dự án ruled all six spec questions
per the proposed defaults, plus the draft-backlog reminder). This is
the single source of truth for BI-1 metric definitions. The older
Group 8 reports (`docs/ANALYTICS_CONTRACT.md`, DEC-029) keep their own
definitions unchanged — notably their invoiced figure still includes
drafts; BI-1 separates drafts, and the UI must note the difference.

## 1. Definitions (formulas)

All figures computed at read time in tenant scope (agency from token
only, DEC-018). No pre-aggregation or cache this round. Money is
decimal strings in the agency base currency; half-up rounding per
step; delta percent is `null` when the previous period is zero;
margin is `null` when revenue is zero.

- **Project revenue (period)** = Σ `invoices.total` for the project
  with stored status `sent` or `paid`, by `issue_date` in period,
  minus billed pass-through lines (principal + markup, tax-scaled)
  reached through `project_expenses.invoice_item_id` — the
  principal is recoverable money, never revenue, and the markup
  counts once via the markup term below (R4, 2026-12-22).
  Hand-written lines with no linked expense stay revenue.
  Drafts are reported separately (`draft_total`); cancelled never
  counts. Revenue and cost run on different time axes (issue date vs
  work date), so short-period profit can be phase-shifted; the
  lifetime column is the primary figure, period is trend support.
- **Time cost** = Σ `duration_minutes / 60 × cost_rate_snapshot` over
  entries started in period (agency-local day bounds). Entries with a
  null snapshot are reported as `missing_snapshot_minutes` /
  `missing_snapshot_entries`, never silently zero.
- **Internal expenses** = Σ `converted_amount` of internal project
  expenses by `spent_on` in period.
- **Pass-through** = Σ `converted_amount` of pass-through expenses,
  reported separately and kept out of service profit; its **markup**
  Σ `converted_amount × markup_percent / 100` counts as project
  income (chủ dự án ruling 11.2), except markup billed on a
  cancelled invoice, which will never be collected.
- **Project profit** = revenue + pass-through markup − time cost −
  internal expenses. **Margin %** = profit / revenue × 100.
  This is project/client profit, NOT whole-company profit — the
  operating-profit layer (section 8, Lat 3) subtracts internal-time
  cost and agency operating costs, and the UI keeps the layers
  labelled apart.
- **Client profit** = sum of its projects (a project belongs to one
  client, no double counting), plus revenue share of agency total.
- **Issued** = Σ invoice totals (`sent` + `paid`) by `issue_date`;
  **collected** = Σ `payments.amount` by `paid_on` (cash basis).
  The two are different metrics and never substitute for each other.
  **Collection rate %** = collected / issued in the same period
  (trend indicator only; different time axes).
- **Outstanding** = Σ (`total` − payments) over stored-`sent`
  invoices at read time. **Aging** splits the overdue part by days
  past `due_date` (agency timezone): 1–30, 31–60, 61–90, over 90.
- **Draft backlog** = count + Σ total of `draft` invoices at read
  time, with oldest draft age — a reminder to process drafts, not
  revenue (chủ dự án supplement 2026-12-16).
- **Period**: `from`/`to` agency-local dates; default the last six
  calendar months including the current one, ending today. Previous
  period is the same number of days immediately before.

## 2. Currency

Consolidation axis is the agency `base_currency`. Invoices/payments
are already base-currency; expenses contribute their manually entered
`converted_amount`. History is never rewritten: a later rate change
does not change past figures. Rows containing foreign-currency
expenses carry `has_manual_conversion: true`; expense drill-down
shows original amount + currency beside the converted amount.

## 3. Permissions (inherited RBAC, no BI-specific keys)

Enforced server-side on API, aggregates, drill-down and CSV alike.

| Surface | Permission | Who holds it |
|---|---|---|
| Profitability projects/clients, data quality, time-entry + expense drill-down, their CSVs | `projects.profitability.view` | Owner only this round (chủ dự án ruling 11.3) |
| Cash flow, receivables aging, invoice + payment drill-down, their CSVs | `invoices.view` | Owner, Admin, Sales, PM, Accountant |

Portal has no BI access (staff ability only).

## 4. Endpoints (staff `/api/v1`, `{data}` envelope)

- `GET /bi/profitability/projects?from&to&client_id&status&sort=profit|margin_percent|revenue`
  — rows with period + `lifetime` figures, totals, previous-period
  totals, `delta_percent`, `draft_backlog`. Each row also carries
  the Lat 1 `estimate` block (BI-101): committed minutes or null,
  lifetime logged minutes, used percent, status
  `not_set`/`on_track`/`warning_80`/`over_100`, pace forecast; the
  CSV export adds estimated/logged minutes, used percent, status.
- `GET /bi/profitability/clients?from&to` — client rows + totals.
- `GET /bi/cash-flow?from&to` — zero-filled months
  `{month, issued, collected, draft}`, totals, collection rate,
  previous totals, deltas, `draft_backlog`.
- `GET /bi/receivables/aging` — outstanding, not-yet-due, four aging
  buckets with counts, `draft_backlog`.
- `GET /bi/data-quality?from&to` — snapshot coverage %, missing
  snapshot minutes/entries, unbilled billable minutes/entries/
  estimated value/missing-rate minutes, active projects missing
  estimate (no project-level `estimated_minutes` set, BI-101),
  projects with cost but no issued invoice, manual
  conversion expense count, `draft_backlog`.
- Drill-down (same period/filters, totals match the summary):
  `GET /bi/drill-down/invoices?kind=draft|overdue|issued&bucket&from&to&project_id&client_id`,
  `GET /bi/drill-down/payments?from&to&project_id&client_id`,
  `GET /bi/drill-down/time-entries?project_id&from&to`,
  `GET /bi/drill-down/expenses?project_id&from&to`.
- CSV (same query + permission as the screen, `locale=vi|en` headers,
  filename carries the period, currency column included):
  `GET /bi/profitability/projects/export`,
  `GET /bi/profitability/clients/export`,
  `GET /bi/cash-flow/export`, `GET /bi/receivables/aging/export`.

## 5. Settled decisions (DEC-044)

1. Drafts separated from issued revenue; draft backlog reminder with
   drill-down to process each draft.
2. Pass-through markup counts in project profit; principal excluded.
3. Profit money stays Owner-only; Accountant sees cash flow/aging.
4. Default period six months + previous-period comparison; lifetime
   project profit column included.
5. Aging buckets 1–30 / 31–60 / 61–90 / over 90 days.
6. Display name "Phân tích kinh doanh" / "Business Insights" (may
   change later).

## 6. BI-2 Productivity & Capacity (BE-041, chủ dự án rulings 2026-12-16)

All six BI-2 spec questions ruled per the proposed defaults.
Hours are exact minutes from `time_entries` started in the period
(agency-local day bounds); computed at read time, no cache.

- **Logged / billable / non-billable minutes** per person, team
  and trend bucket; **billable ratio %** = billable / logged × 100
  (`null` when logged is 0). Never abbreviated in UI copy, to stay
  distinct from the billable *rate* (money per hour).
- **Three-way hour split (Lat 2 / BI-102):** every hour figure also
  splits into `project_billable_minutes`,
  `project_non_billable_minutes` and `internal_minutes`
  (`non_billable_minutes` now means project non-billable only).
  Internal time counts in logged minutes, capacity and the
  committed week like real work, and in the billable-ratio
  denominator. **Internal operating cost** = Σ internal
  minutes/60 × cost snapshot, Owner-only in payload, drill-down
  totals and CSV; missing snapshots surface as
  `internal_missing_snapshot_minutes` with
  `internal_cost_complete: false`, never as zero. Drill-down rows
  carry entry type, activity and linked client/lead and never
  carry money for any role. Filtering by client includes internal
  entries linked to that client (effort attribution, not project
  cost). Example: Accountant 20h × 18 = 360 internal operating
  cost, project profit unchanged. Agency operating costs (rent,
  software…) landed in Lat 3 (section 8); the operating-profit
  layer there is the full figure, this section stays hours-only.
- **Period capacity (Lat 4 / BI-104, real capacity)** =
  scheduled minutes − holiday minutes − confirmed leave minutes
  + confirmed make-up minutes over the period. Scheduled minutes
  come from the work schedule: member override when set,
  otherwise the agency default (`work_schedules`, ISO weekday
  minutes). Per day, holiday deducts first (overlapping holidays
  count once, capped at the scheduled day), confirmed
  annual/unpaid leave next (capped at what remains, so leave on
  a holiday deducts nothing extra), make-up work adds on top
  including non-working days; capacity never goes negative.
  Pending/rejected/cancelled leave never deducts; pending
  minutes/records are reported apart. No schedule at all (no
  override and no agency default) is missing data: capacity
  `null`, `capacity_complete: false`,
  `incomplete_reasons: ["missing_schedule"]`, agency/team/trend
  totals `null` instead of a partial sum — never zero. An
  all-zero schedule is a real, complete zero. Current schedule
  applies to the whole period (no schedule history). Example:
  40h scheduled − 8h confirmed leave = 32h capacity.
  **Capacity utilization %** = logged / period capacity × 100
  (`null` on zero or incomplete capacity). Project/client
  filters null capacity and its breakdown out: a filtered slice
  is not the whole time budget. People/team/trend rows and CSV
  carry `scheduled_minutes`, `holiday_minutes`,
  `leave_minutes`, `makeup_minutes` and `capacity_complete`
  beside the capacity figure.
- **Committed week** (current Mon–Sun agency week, RC-2 formula):
  logged this week + remaining estimate on open tasks where the
  user is the accountable assignee, per task
  `max(estimate − logged on task, 0)`, against the week's real
  capacity (Lat 4). Collaborators never carry estimate
  (DEC-043); their logged minutes count in their own figures.
  Utilization is one decimal: 30h committed on 32h real capacity
  is 93.8%, not 75% of the nominal 40h. Status: under 80%
  `available`, 80–100% `busy`, over 100% `overloaded`; zero
  capacity with commitment is overloaded with `null`
  utilization; missing schedule is `unknown` with `null`
  capacity/utilization.
- Capacity utilization and billable ratio are different questions
  and are never merged into one score; people rows default to
  name order — no ranking, no per-person judgement colours.
- **Unbilled backlog** at read time (not period): billable entries
  with `invoice_item_id` null, by project / person / age bucket
  0–30, 31–60, over 60 calendar days (agency timezone).
  `warning_over_30_days` when any unbilled minute is older than
  30 days. Estimated value = Σ minutes/60 ×
  `billable_rate_snapshot`; missing-rate minutes reported
  separately, never invented. The value is **Owner-only**
  (`projects.profitability.view`); Admin/PM payloads and CSV omit
  the money keys entirely and see minutes only.
- **Teams** sum current members; a person in several teams counts
  in each, so team rows never sum to the agency total, which is
  returned separately over distinct people (`agency_totals`,
  `teams_overlap: true`).
- **Trend** zero-filled week (Mon–Sun) or month buckets clipped
  to the period, bucket capacity is the scoped people's real
  capacity over the clipped days (Lat 4).
- **Period** default: last three calendar months including the
  current one, ending today; previous period same day count.
- **Data quality** (people response): missing-snapshot
  minutes/entries in period, active members without entries,
  zero-capacity members (weekly scheduled minutes = 0), open
  tasks missing estimate, entries on done tasks or
  completed/cancelled projects; Lat 4 adds
  `missing_schedule_members`, `pending_leave_records`,
  `pending_leave_minutes`, `confirmed_leave_minutes` and
  `holiday_minutes` for the period.

Permissions: routes carry `workload.view` (Owner/Admin/PM/Team
Member; Sales/Accountant blocked, Portal has no BI). Inside,
Owner/Admin/PM see the whole team; Team Member is pinned to their
own membership on every endpoint, drill-down and CSV whatever
filters they send.

Endpoints (staff `/api/v1`, `{data}` envelope; filters
`from&to&user_id&team_id&project_id&client_id`):

- `GET /bi/productivity/people` — rows + totals + previous totals
  + deltas + `data_quality`.
- `GET /bi/productivity/teams` — team rows + `agency_totals`.
- `GET /bi/productivity/trend?granularity=week|month` — buckets
  + totals + previous totals + deltas.
- `GET /bi/productivity/unbilled` — backlog by project/person/
  age, warning, oldest age.
- Drill-down (totals match summaries, no rate/money fields):
  `GET /bi/productivity/drill-down/time-entries?user_id&billable&unbilled&from&to&project_id&client_id&team_id`
  (unbilled without dates = all-time backlog),
  `GET /bi/productivity/drill-down/committed-tasks?user_id`,
  `GET /bi/productivity/drill-down/capacity?from&to&user_id&team_id`
  (Lat 4: holiday/leave/make-up source records with effective
  minutes after the priority caps).
- CSV (same query + scope, `locale=vi|en`, money columns only for
  the Owner): `people/export`, `teams/export`, `trend/export`,
  `unbilled/export` under `/bi/productivity/`.

## 7. BI-3 Approval Operations (BE-042, settled 2026-12-17)

All six BI-3 spec questions ruled per the proposed defaults, plus
nine review supplements integrated before implementation. Approval
operations only — no client/staff ranking, no leaderboard.

- **Cohort by sent date**: response figures cover requests whose
  `created_at` falls in the period (agency-local bounds). Sent,
  responded, still-pending-in-cohort and **cohort completion %**
  (responded / sent × 100) travel with every response figure —
  summary, client/project rows, trend buckets, CSV — so a low
  median on a mostly-unanswered cohort is never read as "clients
  respond fast". Mean/median/rates compute over responded requests
  only; responded rows missing `responded_at` are counted and
  excluded from durations, never zeroed.
- **Median response hours is the headline**, mean secondary; one
  long outlier moves the mean, not the median. Approval rate and
  changes-requested rate share the responded denominator.
- **On-time %** judges the response agency-calendar date against
  the **final** `due_date` in force when the client responded
  (`on_time_final_*`; the plain `on_time_*` keys keep this settled
  meaning). Since Lat 5 (BI-105) the **original** deadline is
  judged separately (`on_time_original_*`) over tracked requests
  that had an original deadline, with the extension count beside
  both (`extensions_total`, `extended_requests_count`,
  `extensions_max`; an extension moves an existing deadline
  later). Responded pre-Lat-5 requests have no known original
  deadline: they are counted in `original_not_measurable_count`
  and excluded from the original rate, never zeroed into it.
  Worked example: original due 10/12, extended to 12/12 then
  15/12, approved 14/12 reads on-time-original 0/1, on-time-final
  1/1, extensions 2.
- **Revision rounds by delivery batch** (`batch_rounds`, Lat 5):
  for each object approved in the period, the distinct delivery
  batches that carried a request for it up to that approval —
  batch 1 sent back and batch 2 approved is 2 rounds, however
  many requests each batch held; average + 1 / 2 / 3+
  distribution. A chain containing a pre-Lat-5 request without a
  batch is `not_measurable_count`, excluded from the average.
  Text approvals cannot chain across batches and are reported as
  excluded. A batch holding several files stays incomplete while
  any file is sent back; the resend is the next batch.
- **Repeat requests per approved object**: requests on the same
  logical file (`version_group_id`) or milestone up to an approval
  in the period; average + 1 / 2 / 3+ distribution, kept for
  continuity and labelled as requests, not rounds; a later
  request on an already approved object chains the same way in
  both figures. Text approvals cannot chain and are reported as
  excluded. **Internal processing** is an
  estimate only: changes-requested response → next request sent on
  the same object in the period (median/mean/pairs). Preparation
  before the first send and client view time are not stored.
- **Pending backlog at read time**, groups never merged and free
  to overlap: overdue (due date before agency today; due today is
  not overdue), due today, due soon (1–3 days), long wait (age
  over 14 days), long wait without a due date, no due date,
  reminded (AP-2 stamps), age buckets 0–3 / 4–7 / 8–14 / over 14
  days, oldest waiting request, `warning_long_wait`.
- **Download lock at read time** (AP-4 rules, batched — outstanding
  invoices load once per project set, never one
  `DownloadLock::state()` call per file): armed logical staff
  files, effectively locked, armed-but-downloadable with reason
  (`outstanding_invoices` / `payment_complete` /
  `no_outstanding_invoices`), hidden-from-Portal and
  closed-project counts for review, manual unlocks in period from
  the workspace audit (`manual = true`).
- **Period** default: last three calendar months including the
  current one, ending today; previous period same day count.
  Backlog and lock figures are always at read time.
- **Data quality**: pending without due date, long-wait without
  due date, text requests in cohort, missing
  `responded_at`/`responded_by` counts, and (Lat 5) cohort rows
  predating deadline history / delivery batches
  (`legacy_without_history_count`, `legacy_without_batch_count`)
  — the not-measurable population, shown instead of hidden.

Permissions — operational and financial data are independent,
enforced on API, aggregates, drill-down and CSV:

| Role | BI-3 scope |
|---|---|
| Owner | Everything |
| Admin, PM | Whole agency via `portal.approvals.manage`; money only with `invoices.view` (both hold it today, checked independently — approval permission never implies money) |
| Team Member | Operational data for visible projects only (DEC-016 basis); no money |
| Sales, Accountant | Blocked, even with `invoices.view` — money permission alone never opens approval data |
| Portal | No BI |

Without `invoices.view` the money keys (outstanding invoice
count/balance behind locked files, currency) are omitted from
payloads entirely and money columns from CSV — never zeroed,
never merely hidden in the UI. No single route permission
expresses this gate, so it is checked in the controller.

Endpoints (staff `/api/v1`, `{data}` envelope; filters
`from&to&client_id&project_id`):

- `GET /bi/approvals/summary` — period figures + previous +
  deltas, by object type, repeat requests, batch rounds, pending
  backlog, locked-file totals, manual unlocks, data quality.
- `GET /bi/approvals/clients`, `GET /bi/approvals/projects` —
  name-ordered rows (no ranking), cohort completion included.
- `GET /bi/approvals/trend?granularity=week|month` — zero-filled
  buckets by sent date.
- `GET /bi/approvals/pending` — backlog groups at read time.
- `GET /bi/approvals/locked-files` — armed file rows + totals +
  manual unlocks.
- Drill-down `GET /bi/approvals/drill-down/approvals`
  (`status`/`group=pending|overdue|due_today|due_soon|long_wait|long_wait_no_due|no_due_date`/
  `object_type`/`client_id`/`project_id`, `page`/`per_page`
  default 15 max 100): server-side pagination, `total` and
  `figures` always over the whole filtered set.
- CSV (same query + scope, `locale=vi|en`, money columns only
  with `invoices.view`): `clients/export`, `projects/export`,
  `trend/export`, `pending/export`, `locked-files/export` under
  `/bi/approvals/`.

Performance: computed at read time, no cache. Measured on MySQL 8
with 30,000 seeded requests: the cohort range query rode the
(agency_id, project_id) index at ~11% filtering with filesort;
migration `2026_12_17_100001` adds the index-only
`ar_agency_created_idx` (agency_id, created_at), after which the
plan is a clean range scan. Default three-month cohort + figures
over 3,793 rows measured ~0.28s; a full-year 30,000-row cohort
~1.9s, dominated by model hydration — revisit pre-aggregation
only with further evidence.

## 8. Lat 3 Agency Operating Costs & Operating Profit (BI-103, DEC-045)

Settled defaults: operating costs are **never allocated to
projects** (no official allocation; any future revenue/hours split
would be estimate-only and labelled as such) and operating money
is **Owner-only** this round.

- **Ledger** (`operating_costs`): one real record per period —
  category `premises` / `software` / `marketing` / `equipment` /
  `external_services` / `other`, name, original amount + currency
  beside the hand-entered `converted_amount` (base currency),
  `period_start`/`period_end`, `spent_on` (the period axis for BI;
  defaults to `period_start`), status `active`/`cancelled`,
  `includes_staff_cost` flag, notes, recorder membership.
  Cancelled records stay in the ledger, leave every total, and
  can be reactivated; the API never hard-deletes.
- **Recurring templates** (`operating_cost_templates`): monthly
  or quarterly from a `starts_on` anchor (no-overflow month
  addition, so Jan 31 → Feb 28 → Mar 31), optional `ends_on`,
  active flag. A template is never summed itself; it **generates
  real per-period records** (on create through `generate_until`,
  default today; afterwards explicitly via
  `POST /operating-cost-templates/{id}/generate {until}`, capped
  at 120 occurrences per call). Generation is idempotent on
  `(template_id, period_start)`: existing records — edited,
  cancelled or soft-deleted — are skipped, never overwritten or
  resurrected. Editing a record changes that period only; editing
  a template shapes future occurrences only. Inactive templates
  refuse generation (`422 OPERATING_COST_TEMPLATE_INACTIVE`).
- **Operating profit** = project profit (BI-1 period total) −
  internal-time cost (Lat 2) − active operating costs spent in
  the period. Worked example (plan section 4): 5,600 − 800 −
  1,200 = **3,600**; collected cash stays its own metric.
- **Missing data is never zero**: a period with no active
  operating record returns `operating_costs_total: null` and
  `operating_profit: null` with `complete: false`. Partial month
  coverage (records cover fewer calendar months than the period),
  no internal time, and missing cost snapshots (project or
  internal) also flag `complete: false` with named
  `incomplete_reasons`, beside the computed number.
- **Double-count warning**: `double_count_risk` when an active
  record flagged `includes_staff_cost` overlaps internal time in
  the same period — salary must not be counted both as internal
  hours and as an operating record.
- **Permissions**: `operating_costs.view` / `operating_costs.manage`
  are held by no non-Owner role, so ledger, templates, BI summary,
  drill-down and CSV answer 403 for Admin/Accountant/PM/Sales/
  Team Member; the sidebar entry hides without the permission and
  a direct link answers the 403 page. The profitability payload
  (already Owner-only) embeds the same `operating` summary.

Endpoints (staff `/api/v1`, `{data}` envelope):

- `GET /operating-costs?from&to&category&status=active|cancelled|all`
  — rows, active total, by-category totals. `POST /operating-costs`,
  `PATCH /operating-costs/{id}`,
  `POST /operating-costs/{id}/cancel` / `/reactivate`,
  `GET /operating-costs/export` (CSV, `locale=vi|en`).
- `GET /operating-cost-templates`, `POST /operating-cost-templates`
  (optional `generate_until`), `PATCH /operating-cost-templates/{id}`,
  `POST /operating-cost-templates/{id}/generate`.
- `GET /bi/operating-profit?from&to` — layers, by-category,
  coverage, completeness, previous period + delta (null when
  either side is unrecorded); `GET /bi/operating-profit/export`;
  drill-down `GET /bi/drill-down/operating-costs?from&to&category`
  whose total matches the layer. `GET /bi/data-quality` adds
  operating recorded/count/total, month coverage and the
  double-count flag for the same period.

Migration `2026_12_25_100001` creates both tables (MySQL-safe,
resumable guards, short index names) — acceptance machines run
`php artisan migrate`.

## 9. BI-3 revision reasons (Khoi B, DEC-048, FIX-097)

- Revision rounds (`changes_requested` in the cohort) are counted by primary classification reason: `client_change`, `agency_error`, `scope_addition`, `other`. Each reason reports `primary_count`, `primary_percent_of_classified` (denominator: classified rounds only, so primary shares sum to 100% of classified) and `attached_count` (rounds carrying the reason at all, secondary included; attached counts may exceed the round total).
- Unclassified rounds — including legacy rows from before classification existed — are never inferred into a reason. `revision_unclassified_count` and `revision_unclassified_percent` (denominator: all revision rounds) are data-quality figures, mirrored in `data_quality` with `reclassified_revisions_count` for rounds whose classification was later revised. Worked example: 4 rounds — client primary + agency attached, agency primary, scope primary, 1 unclassified — reads classified 3, unclassified 1 (25% of rounds), each primary 1 (33.33% of classified), `agency_error` attached 2.
- Drill-down accepts `reason=client_change|agency_error|scope_addition|other|unclassified` and each row carries the staff-only classification (null when unclassified). Client/project/trend CSVs add classified/unclassified/unclassified-% columns, primary and attached counts per reason, and the reclassified count. JSON, drill-down and CSV read the same `figures()` computation.
