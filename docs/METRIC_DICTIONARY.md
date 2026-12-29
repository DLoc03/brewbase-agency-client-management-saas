# Metric Dictionary

Status: DEC-045 (2026-12-23), Lat 0 of the BI completion plan.
One definition per metric, shared by Reports, Business Insights,
Dashboard, project profitability and any future Chatbot answer.
Where a screen deliberately differs, the screen states the
difference next to the figure.

## Principles

- BI and reports only read operational data; fixing a formula never
  rewrites source records.
- Missing data is reported as missing, never silently as zero. A
  profit figure computed while some time entries lack a cost
  snapshot is flagged incomplete (`profit_complete: false`) with
  the missing minutes beside it.
- Every money figure traces back to source records (invoice,
  payment, time entry, expense) through drill-down or the record
  list behind it.
- The agency base currency is the consolidation axis. Changing it
  is locked once money data exists (FIX-095); history is never
  relabelled.
- Profit money is Owner-only across API, drill-down, CSV and
  Dashboard. Cash flow and receivables follow `invoices.view`.

## Definitions

| Metric | Definition | Source | Period |
| --- | --- | --- | --- |
| Issued revenue ("Đã xuất") | Sum of invoice totals with stored status `sent` or `paid`. Drafts never count; cancelled invoices count nowhere. | `invoices.total` | By `issue_date` |
| Draft total ("Nháp") | Sum of draft invoice totals, always shown apart from issued revenue, with a backlog reminder when drafts age. | `invoices.total` where status `draft` | By `issue_date` (reports) / at read time (backlog) |
| Collected ("Đã thu") | Cash received: payments summed with no invoice-status filter. | `payments.amount` | By `paid_on` |
| Outstanding ("Công nợ") | Balance due over stored-status `sent` invoices (derived-overdue included) at read time. | Invoice total minus payments | Snapshot |
| Receivables aging | Outstanding split 1–30 / 31–60 / 61–90 / over 90 days past due, agency calendar days. | Sent invoices, `due_date` | Snapshot |
| Pass-through principal ("Gốc chi hộ") | Money advanced for the client and reimbursed. When the expense is linked to an invoice line, the principal is neither revenue nor profit cost. A hand-written line with no linked expense is not inferred to be pass-through. | `project_expenses` kind `pass_through`, `invoice_item_id` | At read time |
| Pass-through markup ("Phụ thu") | `converted_amount × markup_percent`; counts in project profit exactly once. | `project_expenses.markup_percent` | At read time |
| Labour cost ("Chi phí giờ") | `duration_minutes / 60 × cost_rate_snapshot` over entries that carry a snapshot. Entries without a snapshot are reported as missing minutes, never zero cost. | `time_entries` snapshots | By entry date |
| Internal project expenses | Project expenses of kind `internal`, converted amount. | `project_expenses` | At read time |
| Project profit ("Lợi nhuận dự án") | Issued revenue net of linked pass-through principal, plus markup, minus labour cost, minus internal expenses. Flagged incomplete while snapshots are missing. | Above | Period or lifetime |
| Client profit | Project profit summed over the client's projects. Internal time linked to a client is not project cost until an allocation rule is decided. | Above | Period or lifetime |
| Internal time ("Giờ nội bộ") | Time with no project: sales, client care, accounting, administration, training, internal meetings, support, other, plus agency-defined activities. Never billable, never project cost, even when linked to a client/lead for effort attribution. | `time_entries` entry_type `internal` | By entry date |
| Internal operating cost ("Chi phí vận hành giờ nội bộ") | Internal minutes/60 × cost snapshot, Owner-only. Missing snapshots are reported as minutes with the cost flagged incomplete, never zero. Example: Accountant 20h × 18 = 360, project profit unchanged. | `time_entries` snapshots | By entry date |
| Agency operating costs ("Chi phí vận hành agency") | Active operating-ledger records (premises, software, marketing, equipment, external services, other) by `spent_on`; recurring monthly/quarterly templates generate real per-period records that are edited/cancelled individually and never rewritten retroactively. Never allocated to projects. No record in the period is missing data (null), never zero; partial month coverage is flagged. Salary-like records carry `includes_staff_cost` and warn when internal time overlaps (double-count risk). Owner-only. | `operating_costs`, `operating_cost_templates` | By `spent_on` |
| Operating profit ("Lợi nhuận vận hành") | Project profit minus internal-time cost minus agency operating costs. Example: 5,600 − 800 − 1,200 = 3,600. Null while no operating record exists for the period; flagged incomplete for partial coverage, missing internal time or missing snapshots. Project profit alone is never presented as company profit. Owner-only. | Above | Period |
| Unbilled work ("Chưa xuất hoá đơn") | Billable time and pass-through expenses not linked to any invoice line (`invoice_item_id` null), valued at billable snapshot / converted amount plus markup. Missing billable snapshots are reported as minutes apart. Deleting a draft or cancelling a sent invoice releases its records back to unbilled; a cancelled invoice never keeps records billed. | `time_entries`, `project_expenses` | At read time |
| Scheduled minutes ("Giờ lịch") | Minutes from the work schedule over the period: member override when set, otherwise the agency default schedule. No schedule at all is missing data (null, `capacity_complete: false`), never zero; an all-zero schedule is a real zero. | `work_schedules.weekday_minutes` | Period |
| Real capacity ("Sức chứa thật") | Scheduled minutes − holiday minutes − confirmed leave minutes + confirmed make-up minutes. Per day, holiday deducts first (overlapping holidays count once, capped at the scheduled day), confirmed annual/unpaid leave next (capped at what remains), make-up work adds on top including non-working days; capacity never goes negative. Pending/rejected/cancelled leave never deducts; pending minutes are reported apart. Example: 40h scheduled − 8h confirmed leave = 32h capacity; 30h committed = 93.8%. | `work_schedules`, `holidays`, `leave_records` (confirmed) | Period / week |
| Capacity utilisation | Logged minutes over real period capacity; committed-week utilisation is committed minutes (logged + remaining estimate) over real weekly capacity, one decimal. Null when capacity is zero or incomplete. | Above | Period / week |
| Billable rate | Billable minutes over logged minutes, internal time included in the denominator. Distinct from capacity utilisation. | `time_entries.billable` | Period |
| Project estimated hours ("Tổng giờ dự kiến") | Committed hours of one project in exact minutes, optional; null is missing, never zero. Used percent = lifetime logged / estimate; status `warning_80` at >= 80%, `over_100` above 100%. Pace forecast = logged / task-completion share, null without estimate, logged time or completed tasks; forecast above the commitment flags scope-creep risk. Every change is kept in `project_estimate_history` with old/new, reason and actor. | `projects.estimated_minutes`, `time_entries`, `tasks` | Lifetime |

| Approval on-time, final ("Đúng hạn cuối") | Responded requests whose agency-calendar response date is on or before the final `due_date`, over responded requests carrying a final due date. Cohort by sent date. | `approval_requests.due_date`, `responded_at` | Period |
| Approval on-time, original ("Đúng hạn gốc") | Same judgement against `original_due_date` pinned at creation, over tracked responded requests that had an original deadline. Pre-Lat-5 rows are not measurable (`original_not_measurable_count`), excluded, never zeroed. Example: original 10/12, extended to 12/12 then 15/12, approved 14/12 = original 0/1, final 1/1. | `approval_requests.original_due_date`, `due_history_tracked_at` | Period |
| Approval extensions ("Gia hạn") | Deadline moves to a later date with an old date set, from `approval_due_date_changes`; setting the first date or clearing one is a change, not an extension. Reported as total, requests extended and max per request. | `approval_due_date_changes` | Period cohort |
| Revision rounds by batch ("Vòng sửa theo đợt") | Distinct delivery batches carrying a request for an object up to its approval in the period; batch 1 sent back + batch 2 approved = 2. Chains containing a pre-Lat-5 request without a batch are not measurable and excluded from the average; text approvals cannot chain. A batch with any file sent back is incomplete. | `delivery_batches`, `approval_requests.delivery_batch_id` | Period (approval date) |

## Worked example (standard scenario)

Labour 170, internal expenses 100, pass-through principal 200 with
10% markup (20), service invoice 360 issued and collected.

- Before the pass-through is invoiced: issued revenue 360,
  collected 360, project profit vs issued 90, draft total 220 shown
  apart while the pass-through draft exists.
- After issuing and collecting the 220 pass-through invoice (or one
  combined 580 invoice): issued revenue net of principal 380,
  project profit 110 on every screen — Reports, BI-1, project
  profitability. The 200 principal never inflates revenue or
  profit; the 20 markup counts once.

## Anti-double-billing rule

Time-to-Billing claims records by stamping `invoice_item_id`;
deleting the draft releases them. A hand-written invoice claims
nothing, so billable records left unlinked remain billable and
could be invoiced a second time. Invoice create/show responses
therefore carry `meta.unbilled_records` when the project still has
unlinked billable time or pass-through expenses, and the invoice
and profitability screens warn with the amounts. No link is ever
inferred from a hand-written line.

## Scope-change and revision-reason definitions (Khoi B, DEC-048, 2026-12-29)

- **Revision round by primary reason**: a `changes_requested` approval in the cohort, counted once under its primary classification reason. Denominator for a reason share is classified rounds only.
- **Attached count**: rounds carrying a reason as primary or secondary; may exceed the round total and is never a share denominator.
- **Unclassified share**: unclassified revision rounds over all revision rounds; a data-quality figure. Legacy rounds stay unclassified until staff classify them.
- **Scope-change agreed total**: sum of deltas over `agreed` scope changes only. Draft + pending deltas form the proposed total, reported apart. A null delta means the aspect does not change; an aspect with no recorded delta totals null, not zero.
- **Hours reconciliation**: original estimate (first estimate-history value, else current estimate) + agreed hour delta, compared with the current estimate. Scope changes never rewrite the estimate, budget or due date.

## Change log

- 2026-12-29 (FIX-097, DEC-048): revision rounds by primary reason, attached counts, unclassified share, scope-change agreed/proposed totals and hours reconciliation defined.

- 2026-12-25 (DEC-045, Lat 5 / BI-105): approval on-time split
  original vs final deadline with extension counts, and revision
  rounds by delivery batch defined; pre-Lat-5 rows are not
  measurable, never invented. Example: original 10/12 extended
  twice to 15/12, approved 14/12 = original 0/1, final 1/1,
  extensions 2; batch 1 sent back + batch 2 approved = 2 rounds.

- 2026-12-25 (DEC-045, Lat 4 / BI-104): real capacity defined —
  work schedules (agency default + member override), holidays,
  confirmed annual/unpaid leave and make-up work with per-day
  priority caps; missing schedule is null/incomplete, never zero;
  pending leave reported apart. Example 40h − 8h = 32h, 30h
  committed = 93.8%.

- 2026-12-25 (DEC-045, Lat 3 / BI-103): agency operating-cost
  ledger + recurring templates and the operating-profit layer
  defined; missing operating data is null/incomplete, never zero;
  salary double-count warning added.

- 2026-12-24 (DEC-045, Lat 2 / BI-102): internal time and internal
  operating cost defined; hour figures split project billable /
  project non-billable / internal everywhere in BI-2.

- 2026-12-24 (DEC-045, Lat 1 / BI-101): project estimated hours
  added with change history, 80%/100% thresholds and pace forecast;
  BI data quality now counts active projects with no project-level
  estimate set.
- 2026-12-23 (DEC-045, Lat 0): issued-revenue definition unified
  across Reports, project/client figures and BI (previously Reports
  and project totals included drafts); draft totals reported apart;
  `profit_complete` flag and unbilled-records warning added.
