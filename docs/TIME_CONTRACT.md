# TIME_CONTRACT — Resource & Time-to-Billing (Hướng 1)

Approved direction: DEC-041 (2026-12-12). Four slices RC-1 → RC-4
(BE-028/FE-047 → BE-031/FE-050), each accepted independently.
Chủ dự án rulings recorded in DEC-041 govern: manual time entry first (no
timer in RC-1), cost rate Owner-only when RC-2 lands, billed time
counted in exact minutes, non-billable time attaches to a real
project with `billable = false`.

## 1. RC-1 scope (BE-028)

**In scope:** manual time entries, task estimates, own-vs-team
visibility, edit trace, billed lock marker.
**Out of scope:** timer, rates/capacity (RC-2), project expenses and
profitability (RC-3), invoice generation from time (RC-4), payroll,
leave, client-side timesheet approval, Portal visibility of hours,
agency-level operating costs.

## 2. Data model

### `tasks` addition
- `estimated_minutes` (unsigned integer, nullable) — optional
  estimate set on task create/update.

### `time_entries`
- `id`, `agency_id` (BelongsToAgency, DEC-018 fail-closed scope).
- `membership_id` — the staff membership that did the work; always
  the caller's own membership at creation (never client input).
- `project_id` (required for project entries, null for internal
  entries since Lat 2 — see §11), `task_id` (nullable; must belong
  to the same project when set).
- `started_at`, `ended_at` (both required; ended after started; one
  entry covers at most 24 hours), `duration_minutes` (computed
  server-side from the interval, exact minutes).
- `billable` (boolean, default true), `note` (nullable, max 1000).
- `source` — `manual` in RC-1; the column exists so a later timer
  slice can distinguish its rows.
- `cost_rate_snapshot`, `billable_rate_snapshot` (decimal, nullable)
  — created now, written by RC-2, **never serialized** by RC-1
  endpoints (cost rates are Owner-only).
- `invoice_item_id` (nullable FK, nullOnDelete) — the billed marker
  RC-4 sets; deleting a draft invoice releases its entries.
- Edit trace: `edited_by` (FK users, nullable), `edited_at`,
  `original_started_at`, `original_ended_at`,
  `original_duration_minutes` — the first correction pins the
  original interval; later edits keep pointing at it.
- Timestamps. No soft deletes: an unbilled entry may be deleted.

## 3. Permissions

| Permission | Owner | Admin | Sales Mgr | PM | Accountant | Team Member |
|---|---|---|---|---|---|---|
| `time.view` | ✓ (implicit) | ✓ | ✓ | ✓ | ✓ | ✓ |

Recording and correcting **own** entries needs only `time.view`.
Scope is decided in the API by role, like workload: Owner/Admin/PM
see and may correct the whole team's project entries; every other
staff role sees and touches only their own (another member's entry
reads as 404, mutation answers 403 `FORBIDDEN`). Internal entries
follow the stricter Lat 2 rule in §11 (Owner/Admin only, with a
reason).

## 4. Endpoints

All under `/api/v1`, staff ability + tenant middleware,
`permission:time.view`.

- `GET /time-entries` — paginated (default 15, max 100), newest
  first. Filters: `project_id`, `task_id`, `membership_id`,
  `billable`, `from`/`to` (on `started_at`). Response carries
  `totals` (`total_minutes`, `billable_minutes`,
  `non_billable_minutes`) computed over the whole filtered set,
  inside the caller's scope.
- `POST /time-entries` — create own entry. Body: `project_id`
  (required), `task_id` (nullable), `started_at`, `ended_at`,
  `billable`, `note`. 201 with the entry.
- `GET /time-entries/{id}` — one entry, scope-guarded (404 outside
  scope or tenant).
- `PATCH /time-entries/{id}` — partial update; the interval is
  validated against stored values when only one side is sent.
  Moving to another project without naming a task clears the task
  link. Every update stamps `edited_by`/`edited_at`.
- `DELETE /time-entries/{id}` — 204.

Cross references: a project/task from another agency, or a task
from another project, answers 422 `CROSS_TENANT_REFERENCE` with
`details.field`; a nonexistent reference is a plain validation
error. A billed entry (`invoice_item_id` set) refuses update and
delete with 422 `TIME_ENTRY_BILLED_LOCKED`.

Entry payload: `id`, `membership_id`, `member {id,name,email}`,
`project {id,name}`, `task {id,title}|null`, `started_at`,
`ended_at`, `duration_minutes`, `billable`, `note`, `source`,
`billed`, `edited_by`, `edited_at`, `original_started_at`,
`original_ended_at`, `original_duration_minutes`, timestamps.
No rate or money field is ever present in RC-1.

## 5. Task estimate vs actual

Task create/update accept `estimated_minutes` (nullable, 0–100000).
Every task payload carries `estimated_minutes` and
`logged_minutes` (sum of its time entries; list/detail use a SQL
aggregate, other responses compute it on read).

## 6. Later slices (recorded, not built here)

- RC-3: project expenses (pass-through/internal) + profitability.
- RC-4: draft invoice generation from billable unbilled entries and
  pass-through expenses, billed marking, release on draft delete.

## 7. RC-2 scope (BE-029)

### Membership rates + capacity
- `memberships.cost_rate`, `memberships.billable_rate` (decimal,
  nullable) — hourly rates in the agency `base_currency`.
- `memberships.weekly_capacity_minutes` (unsigned integer, default
  2400 — a 40-hour week). Since Lat 4 (BI-104) the work schedule
  is the source of truth for capacity; this column is a mirror of
  the effective weekly scheduled total. Editing it directly
  (rates screen, seeds) rewrites the member schedule override as
  a Mon–Fri spread of that total.
- Permissions `time.rates.view` / `time.rates.manage` exist in the
  catalogue but **no non-Owner role holds them this round** (chủ dự án
  ruling: cost rate Owner-only; Admin/Accountant not yet). The
  Owner holds every permission implicitly. Billable rate travels
  with the same permissions. Rates are serialized **only** by the
  two endpoints below — directory, time-entry and capacity
  payloads never carry a rate field.

### Rate endpoints
- `GET /time/rates` (`permission:time.rates.view`) — active staff
  memberships with `membership_id`, `user_id`, `name`, `email`,
  `roles`, `cost_rate`, `billable_rate`,
  `weekly_capacity_minutes`, plus top-level `currency`.
- `PATCH /time/rates/{membership}` (`permission:time.rates.manage`)
  — partial update of the three fields; rates nullable, numeric,
  `min:0`; capacity integer 0–10080. A membership from another
  agency or a client membership answers 404.

### Snapshot rule
`POST /time-entries` copies the recording membership's current
`cost_rate`/`billable_rate` into `cost_rate_snapshot` /
`billable_rate_snapshot`. Editing an entry never re-snapshots, and
changing a rate never rewrites existing entries. Entries recorded
before rates were set keep null snapshots; RC-3 profitability must
surface missing snapshots instead of counting them as zero.

### Weekly capacity
- `GET /time/capacity` (`permission:workload.view`, same own-vs-team
  scope as workload; workload-lite itself is untouched).
- Week runs Monday–Sunday in the agency timezone; `?week=YYYY-MM-DD`
  selects any day inside the wanted week (default: current week).
  Response carries `week {start, end, timezone}`.
- Per active staff member: `weekly_capacity_minutes` (real
  capacity of the week, Lat 4), `logged_minutes` (entries whose
  `started_at` falls inside the agency-local week),
  `remaining_estimate_minutes` (open assigned tasks, per task
  `max(estimated_minutes − logged on task, 0)`; tasks without an
  estimate contribute 0), `committed_minutes` (logged +
  remaining), `utilization_percent` (committed/capacity, one
  decimal, null when capacity is 0 or incomplete) and `status`:
  `available` below 80% committed, `busy` from 80% to 100%,
  `overloaded` above 100% (any committed minutes with zero
  capacity is overloaded), `unknown` when no schedule exists.
  The breakdown rides beside it: `schedule_source`
  (`member`/`agency`/`missing`), `scheduled_minutes`,
  `holiday_minutes`, `leave_minutes`, `annual_leave_minutes`,
  `unpaid_leave_minutes`, `makeup_minutes`, `capacity_minutes`,
  `capacity_complete`, `incomplete_reasons`,
  `pending_leave_minutes`, `pending_leave_records`.
- Capacity is observational only: no auto-assignment.

### Work schedules, holidays, leave (Lat 4 / BI-104, DEC-045)

Real capacity = scheduled − holiday − confirmed leave +
confirmed make-up, computed per day with priority caps (holiday
first, leave capped at the remaining scheduled day, make-up adds
on top; never negative). Example: 40h scheduled − 8h confirmed
leave = 32h capacity; 30h committed = 93.8%.

- `work_schedules`: one agency default (`membership_id` null)
  plus optional per-member overrides replacing it entirely;
  `weekday_minutes` maps ISO weekday 1 (Mon) .. 7 (Sun) to
  minutes. New agencies start Mon–Fri 8h; existing agencies were
  backfilled the same way, and members whose weekly capacity
  differed from 2400 received a Mon–Fri override with that
  total, so numbers did not change on upgrade. Removing the
  agency default leaves members without an override with null,
  incomplete capacity — missing data, never zero.
- `holidays`: agency-wide, `starts_on`/`ends_on`,
  `minutes_per_day` null = whole scheduled day; cancelled
  holidays stay for audit and never deduct.
- `leave_records`: `annual_leave` / `unpaid_leave` /
  `makeup_work` per membership, `minutes_per_day` null on leave
  = whole scheduled day; make-up work requires explicit minutes.
  Status `pending` → `confirmed` / `rejected`, or `cancelled`.
  Only confirmed records move capacity.
- Permissions: every staff member records their own leave under
  `time.view` (starts `pending`, editable/cancellable while
  pending or rejected; editing a rejected record returns it to
  pending). `leave.manage` (Owner/Admin) confirms/rejects,
  creates/edits records for other members (created confirmed),
  and manages holidays and schedules. Owner/Admin/PM see the
  whole team's leave and capacity without money; Member, Sales
  and Accountant see only their own records, and capacity/BI
  surfaces stay behind `workload.view`.
- Endpoints: `GET/POST /leave-records`,
  `GET /leave-records/export` (CSV, same scope),
  `PATCH /leave-records/{id}`,
  `POST /leave-records/{id}/confirm|reject|cancel`,
  `GET/POST /holidays`, `PATCH /holidays/{id}`,
  `POST /holidays/{id}/cancel|reactivate`,
  `GET /work-schedules`, `PUT/DELETE /work-schedules/agency`,
  `PUT/DELETE /work-schedules/members/{membership}`.
  Cross-agency records answer 404.

## 8. RC-3 scope (BE-030)

### Project expenses
- `project_expenses` (tenant scope, soft deletes): `project_id`,
  recording `membership_id`, `kind` (`pass_through` paid on the
  client's behalf / `internal` project cost only), fixed
  `category` (`domain`, `hosting`, `stock`, `printing`,
  `outsourcing`, `other`), `description`, original `amount` +
  `currency`, hand-entered `converted_amount` in the agency base
  currency (defaults to `amount` when omitted), optional
  `markup_percent` (default 0, applied when RC-4 bills),
  `spent_on`, private receipt metadata (stored path never
  serialized), nullable `invoice_item_id` billed marker
  (nullOnDelete).
- Permissions `expenses.view` / `expenses.manage`: Owner, Admin,
  Project Manager, Accountant. Team Member and Sales Manager hold
  neither.
- `GET /projects/{project}/expenses` — paginated, newest spent
  first, `kind`/`category` filters, `totals` per kind in base
  currency over the filtered set. `POST` creates (multipart with
  optional `receipt`, Portal file limits). `PATCH`/`DELETE
  .../expenses/{id}`; a receipt replacement rides a multipart POST
  with `_method=PATCH`. `GET .../expenses/{id}/receipt` streams
  the private receipt. A billed expense refuses update/delete
  with 422 `EXPENSE_BILLED_LOCKED`. Another agency's project, or
  one the caller cannot view, answers 404.

### Profitability
- `GET /projects/{project}/profitability` (`projects.view` route;
  controller gates the payload). Owner (via
  `projects.profitability.view`, held by no non-Owner role this
  round) receives `hours` + `money`; Admin, Project Manager and
  Accountant receive `hours` only (all members), a Team Member who
  belongs to the project receives `hours` with `by_member` cut to
  their own row, and Sales is refused 403 (DEC-047). No money keys
  are present for anyone but the Owner.
- `hours`: total/billable/non-billable minutes, summed task
  estimate, per-member and per-task (estimate vs logged) rows.
- `money` (base currency): `budget`, `invoiced_total` (issued
  `sent`/`paid` only, net of billed pass-through principal —
  R4 2026-12-22; drafts do not count as issued, and only the
  markup of an issued pass-through line counts. This differs
  from the project payload's budget-basis `invoiced_total`),
  `collected_total` (payments on issued invoices, net of each
  payment's proportional pass-through principal share),
  `time_cost` =
  sum(duration_minutes / 60 * cost_rate_snapshot) over entries
  carrying a snapshot, `time_cost_missing_rate_minutes` /
  `_entries` for entries without one (never silently zero),
  `internal_expenses_total`, `total_cost` (time + internal),
  `profit_vs_invoiced`, `profit_vs_collected`,
  `margin_percent_vs_invoiced` (null when nothing invoiced),
  `cost_vs_budget_percent` (null without a positive budget), and
  `pass_through {spent_total, billed_total, unbilled_total}` —
  recoverable money, kept out of the service profit figures.
  Markup is not part of spent totals; RC-4 applies it at billing.

## 9. RC-4 scope (BE-031)

### Time-to-billing
- `GET /projects/{project}/unbilled` and
  `POST /projects/{project}/unbilled/invoice`, both behind the
  Finance `invoices.create` permission (DEC-041 — no new key).
  Another agency's project, or one the caller cannot view, 404.
- Preview: unbilled billable entries grouped by member + billable
  rate snapshot (`minutes`, exact `hours`, `billable_rate`,
  `amount`, `entry_ids`, per-entry detail), entries without a
  billable snapshot under `missing_rate_entries` (surfaced, never
  priced by guessing), unbilled pass-through expenses
  (`converted_amount`, `markup_percent`, `billable_amount`), and
  `totals` in the agency base currency. Non-billable time and
  internal expenses never appear.
- Generate: optional `time_entry_ids` / `expense_ids` selection —
  omitting a list bills everything eligible on that side, an
  explicit empty list bills nothing from it; optional
  `issue_date`, `due_date`, `tax_rate`, `notes` mirror the Finance
  store request. The invoice is a draft on the project's client
  through the existing Finance flow (numbering, stored totals).
- Money: time counts exact minutes (chủ dự án ruling, no rounding to
  increments) — line quantity is minutes/60 hours
  (`invoice_items.quantity` widened to decimal(12,4) by migration
  so 100 minutes stores 1.6667), unit_price is the billable rate
  snapshot, amount is minutes/60 x rate rounded half-up to 2
  decimals. Each pass-through expense is its own line labelled
  `Pass-through — {description}` at
  converted_amount x (1 + markup_percent/100), half-up 2 decimals,
  base currency.
- Marking: selected rows are locked and eligibility re-checked
  inside the generating transaction, then stamped with
  `invoice_item_id`; concurrent generations cannot double-bill.
  Refusals (422, localized): `BILLING_NOTHING_SELECTED` (nothing
  eligible/selected), `BILLING_MISSING_RATE` (explicit selection
  contains a snapshot-less entry; generate-all simply skips
  those), `BILLING_RECORD_NOT_ELIGIBLE` (already billed,
  non-billable, or internal), `CROSS_TENANT_REFERENCE` (selected
  id outside this project/agency).
- Release: deleting a draft invoice deletes its line items first,
  so the nullOnDelete marker returns its time entries and
  expenses to unbilled. Editing a draft's items wholesale releases
  the same way. A sent invoice keeps its records locked; cancel
  follows the existing Finance flow and does not release.

## 10. RC-5a scope (BE-032) — Backfill Time Entry Costs

Chủ dự án-approved Implementation Plan 2026-12-14 (six rulings: Owner-only
backfill, optional reason, history seeded from the migration day,
billable fill optional default off, batch cap 500, Vietnamese UI
name in FE-051).

### Rate history
- Migration adds `membership_rate_history` (tenant-scoped:
  membership, nullable cost/billable rate, `effective_from` date,
  `effective_to` date null = in force, `created_by`) and seeds one
  open period per membership already carrying a rate, effective
  the day the migration runs. Past overwritten rates cannot be
  reconstructed, so entries older than the seed price through
  Current Rate instead.
- `memberships.cost_rate/billable_rate` remain the current rates;
  every RC-2 -> RC-4 reader is unchanged. A rate edit via
  `PATCH /time/rates/{membership}` writes history in the same
  transaction under a membership row lock: the open period closes
  the day before the new `effective_from` (optional, default today
  in the agency timezone) and a new period opens carrying the
  member's full rate pair; clearing both rates closes the open
  period without opening one; a same-day correction rewrites the
  open period in place. A new period reaching into a closed period
  or starting before the open period began is refused 422
  `BACKFILL_RATE_OVERLAP` (localized EN/VI). Capacity-only edits
  write no history.

### Workspace audit
- Migration adds `workspace_audit_logs` (tenant-scoped, actor
  id/name/email/role snapshot with no foreign key, stable action
  key, target snapshot, secret-scrubbed metadata JSON, ip,
  `created_at` only), mirroring the Platform Console audit design
  (SA-5) without touching `platform_audit_logs`. The single write
  point is `App\Support\WorkspaceAudit`; callers record inside the
  action's transaction. First action:
  `time_entry.cost_backfilled`. No audit UI in this slice.

### Backfill endpoints (permission `time.backfill`, Owner-only)
- `GET /time/backfill/missing` — entries missing a cost snapshot
  (filters `membership_id`, `project_id`, `task_id`, `from`, `to`,
  `status=missing|has_snapshot|all`, standard pagination, totals
  over the filtered set, `missing_reason` =
  `recorded_before_rate` | `no_rate_ever`).
- `POST /time/backfill/preview` and `POST /time/backfill` — body
  `time_entry_ids` (1..500), `method=current|historical`,
  optional `include_billable` (default false), execute also takes
  optional `reason`. Ids outside the agency refuse the whole
  request 422 `CROSS_TENANT_REFERENCE`.
- Resolution per record: an existing snapshot is never
  overwritten (`already_has_snapshot`); Current prices from the
  membership's current rates and warns
  `current_differs_from_historical` when a covering history period
  priced the member differently; Historical prices from the one
  period covering the work date (agency timezone) — none is
  `no_rate_for_date`, several is `overlapping_rates` and never
  auto-picked. Estimated cost is exact minutes/60 x applied rate,
  half-up 2 decimals, base currency. Already-billed entries may
  still be backfilled (cost never affects a generated invoice).
- Execute re-checks under row locks in id order inside one
  transaction, fills only still-null snapshot columns via
  conditional update, and returns per-record `success`/`failed`
  with reasons — partial batches keep their successes, retries
  are safe, and a concurrent execute turns into
  `already_has_snapshot` instead of an overwrite. One audit row
  per success in the same transaction carries batch id, method,
  rate-history id (null for Current), applied rates, minutes,
  cost before (null) / after, and the optional reason.
- Profitability computes at read time, so backfilled cost lands
  in project figures immediately and the missing-snapshot warning
  drops; Time-to-Billing is untouched unless `include_billable`
  fills a missing billable snapshot from the same source.

## 11. Lat 2 scope (BI-102) — Internal time (DEC-045, DEC-047)

- `time_entries.entry_type` is `project` (default, all pre-Lat-2
  rows) or `internal`. An internal entry has no project and no
  task, is never billable (`billable=false`, no billable-rate
  snapshot, never invoiceable, never in unbilled/project-profit
  figures — even when linked to a client), and always copies the
  cost-rate snapshot like project time. Missing snapshot is
  reported as missing minutes with the cost flagged incomplete,
  never as zero cost.
- Exactly one activity: a standard key (`sales`, `client_care`,
  `accounting`, `administration`, `training`, `internal_meeting`,
  `support`, `other` — labels localized in the web app) or an
  agency-defined `internal_activity_categories` row. Custom
  categories are deactivated, never deleted, so old entries keep
  their label; an inactive category cannot be picked for new or
  changed entries but stays on entries that already carry it.
  Managing categories needs `time.activities.manage`
  (Owner/Admin); the catalogue endpoint
  `GET /time-entries/internal-activities` needs only `time.view`.
- Optional `client_id` / `lead_id` link records whose sale or care
  the work served. The link attributes effort (BI client filter
  includes it) but never becomes project cost or reduces project
  profit; allocation into project profit needs its own decision.
- Everyone records and edits their own internal time. Editing or
  deleting another member's internal entry is Owner/Admin only and
  requires `edit_reason` (422 `TIME_ENTRY_EDIT_REASON_REQUIRED`);
  the reason is stored on the entry and a workspace audit row is
  written (`time_entry.internal_edited_by_other` /
  `time_entry.internal_deleted_by_other`). Project entries keep
  the RC-1 correction scope above. Converting an unbilled entry
  between project and internal is allowed when the full target
  shape is sent; converting to internal clears the billable-rate
  snapshot.
- List filters gain `entry_type`, `activity` (standard key or
  `custom:<id>`), `client_id`, `lead_id`; totals split into
  project billable / project non-billable / internal minutes.
  Entry payloads carry the activity, linked client/lead and edit
  reason, and still never carry rates or money.
- Worked example: an Accountant logs 20h of `accounting` at a cost
  snapshot of 18/h → 360 of internal operating cost in BI-2,
  project profit unchanged.
