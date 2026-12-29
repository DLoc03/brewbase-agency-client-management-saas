# Portal & Collaboration Contract — BE-011 (Client Portal & Collaboration, Group 7)

Approved by the project owner as proposed on 2026-11-27 (DEC-028) — all twelve decision points (section 9) were accepted exactly as recommended. This contract is the single source of truth for the Group 7 MVP: **Client Dashboard, selective Project Progress, File Sharing, Feedback & Comments, Approval Requests, and Communication History**. It builds on the Auth/Tenancy/RBAC platform (BE-003, reworked by DEC-018), the Project module (BE-006) and Finance (BE-008), and it implements the two Portal notification types reserved by the Group 6 contract (DEC-026).

State of the Portal before this contract (verified in code at `bb2d63d`): the Portal API was read-only — `GET /portal/projects`, `GET /portal/projects/{id}`, `GET /portal/invoices`, `GET /portal/invoices/{id}` — pinned to the `client_id` of the membership bound to the token (`Tenant::membership()->client_id`). The Portal showed **every** milestone/task of a project (including internal work), did **not** filter project status (draft/cancelled projects were visible to the client), and computed progress over all tasks. The API had no file-upload mechanism anywhere. This contract closes those gaps.

## 1. Scope (MVP, per docs/MVP_SCOPE.md Group 7)

**In scope**

- **Selective visibility**: the agency picks which milestones/tasks appear in the Portal; draft/cancelled projects never reach the Portal; Portal progress is computed over the visible subset only.
- **File Sharing**: the agency uploads deliverables/documents to a project and the client downloads them; the client uploads files back. Per-client/per-project authorization, configurable size/type limits.
- **Feedback & Comments**: one discussion thread per project between the client and the agency (no realtime chat).
- **Approval Requests (simple)**: the agency creates a request (for a file, a milestone, or a written hand-over) → the client Approves / Requests Changes with a comment → status and history are stored; notifications flow per section 5.
- **Client Dashboard**: projects + progress, approvals waiting on the client, unpaid invoices, recent files — one aggregate call.
- **Communication History**: one per-project feed composed at read time from comments + approvals + public invoice events. No new activity table, no separate messaging system.

**Out of scope (Phase 2)**: realtime chat; white-label/custom Portal domains; per-file comment threads; e-signature / a contract module; automatic emails to clients (dunning, approval reminders); push notifications; exposing more internal task detail (checklist, assignees) to clients.

## 2. Data model

Common rules: every new table uses the `BelongsToAgency` trait (fail-closed, DEC-018) and soft deletes; only the Backend creates migrations.

### 2.1 Visibility columns (additive migration, no new table)

| Column | Type | Default | Meaning |
|---|---|---|---|
| `milestones.client_visible` | boolean | `true` | Whether the milestone appears in the Portal |
| `tasks.client_visible` | boolean | `true` | Whether the task appears in the Portal |

Default `true` preserves the pre-contract behaviour (the Portal used to show everything) — the agency hides items as needed instead of the Portal starting empty until someone opts items in. The flag is set through the existing task/milestone PATCH endpoints (a new field in their FormRequests); no parallel endpoint exists. Internal resources expose the flag so the FE can render the toggles.

### 2.2 Table `project_files`

| Column | Notes |
|---|---|
| id | |
| agency_id | from the tenant context |
| project_id | FK projects, cascade |
| uploaded_by | FK users — the uploading identity (staff or client) |
| uploader_kind | `staff` \| `client` (the kind of the membership used at upload time) |
| original_name | the original file name, used for display and download |
| stored_path | path on the private disk — **never** exposed in a response |
| mime_type / size_bytes | taken from the real uploaded file, never from client input |
| client_visible | boolean — the sole Portal visibility gate (default `true`, client uploads start visible); staff hiding a file hides it from the client even when the client uploaded it (FIX-091) |
| timestamps / softDeletes | |

Index `(agency_id, project_id)`. Physical files live on the `local` private disk (`storage/app/private`, already configured in `config/filesystems.php`), under an agency/project-scoped path with an unguessable name. Downloads always stream through an authorized endpoint; the `public` disk and direct URLs are never used. Deleting a record also deletes the physical file.

Limits (decision Q4) live in `config/portal.php` (`portal.files.max_size_kb`, `portal.files.extensions`, `portal.files.disk`), tunable via `PORTAL_FILE_*` environment variables: default **20 MB per file** and the extension allowlist `pdf, doc, docx, xls, xlsx, ppt, pptx, zip, png, jpg, jpeg, txt, csv`. Size and extension are validated server-side against the real uploaded file.

### 2.3 Table `portal_comments` (its own table, separate from `task_comments`)

| Column | Notes |
|---|---|
| id | |
| agency_id | |
| project_id | the thread is per project |
| author_id | FK users — the writing identity (staff or client) |
| author_kind | `staff` \| `client` |
| body | text, max 5000 characters (consistent with existing description/comment limits) |
| timestamps / softDeletes | |

Rationale for a separate table: `task_comments` are internal, task-bound, and must **never** be exposed to the Portal (stated on the model itself). A separate per-project table puts the exposure boundary in the data layer instead of depending on display filtering.

### 2.4 Table `approval_requests`

| Column | Notes |
|---|---|
| id | |
| agency_id | |
| project_id | |
| file_id | nullable FK project_files — approving a deliverable file |
| milestone_id | nullable FK milestones — approving a milestone |
| title | the "what" of a free-text hand-over; required unless the request points at a file/milestone, in which case the controller defaults it from the target's name when omitted (the column itself is nullable for that case) |
| description | nullable — what the agency wants the client to review |
| created_by | FK users (staff) |
| status | `pending` \| `approved` \| `changes_requested` |
| response_comment | nullable — the client's comment (mandatory for `changes_requested`, section 9 Q6) |
| responded_by | nullable FK users — the portal account that responded |
| responded_at | nullable datetime |
| timestamps / softDeletes | |

A request is answered **exactly once**: once `approved`/`changes_requested` it is immutable — asking again means a new request (history is preserved). A still-`pending` request may be cancelled by the agency (soft delete).

## 3. API

Common conventions: the Portal uses the Sanctum `portal` ability + `tenant` middleware as today, and every query is pinned to the membership's `client_id` — an id belonging to another client answers 404. The internal side uses the `app` ability + permission middleware as today. Errors use the standard `{error:{code,message}}` shape with messages from `lang/en|vi/api.php`.

### 3.1 Portal (client)

| Endpoint | Behaviour |
|---|---|
| `GET /portal/dashboard` | One aggregate call: projects (id, name, status, visible progress), `pending_approvals` (count + compact list with project), `unpaid_invoices` (count + total balance due; the client's issued invoices only — stored status `sent`, which includes derived-overdue, with balance > 0), `recent_files` (the 5 newest client-visible files) |
| `GET /portal/projects` · `GET /portal/projects/{id}` | **Changed**: `draft`/`cancelled` projects excluded; milestones/tasks filtered by `client_visible`; `progress_percent` and counts computed **over the visible subset only** |
| `GET /portal/projects/{id}/files` | Files the client may see: `client_visible = true` only, whoever uploaded them (FIX-091). Metadata only (no `stored_path`) |
| `POST /portal/projects/{id}/files` | Client upload (multipart) — same size/type limits as the staff side |
| `GET /portal/projects/{id}/files/{fileId}/download` | Streams the file when it belongs to one of the client's projects and is visible to the client; otherwise 404 |
| `DELETE /portal/projects/{id}/files/{fileId}` | The client may delete only files uploaded by the client side (`uploader_kind = client`); agency files answer 404 |
| `GET /portal/projects/{id}/comments` | The project's thread, conversation order (oldest first), standard pagination |
| `POST /portal/projects/{id}/comments` | Client writes a comment → fires `portal.comment` (section 5) |
| `GET /portal/projects/{id}/approvals` | The project's approval requests, pending first, answered history included |
| `POST /portal/projects/{id}/approvals/{approvalId}/respond` | Body: `decision` (`approved` \| `changes_requested`) + `comment` (mandatory for `changes_requested`). An already-answered request answers 422 `APPROVAL_ALREADY_RESPONDED`. Fires `portal.approval_response` |
| `GET /portal/projects/{id}/history` | The composed communication history (section 6) |

### 3.2 Internal (staff)

| Endpoint | Permission | Behaviour |
|---|---|---|
| `PATCH /tasks/{task}` · `PATCH /projects/{project}/milestones/{milestone}` | existing (`tasks.update` / `milestones.manage`) | Accept the additional `client_visible` field — no new endpoint |
| `GET /projects/{project}/files` | `projects.view` | All files of the project (including hidden staff uploads and client uploads) |
| `POST /projects/{project}/files` | `portal.files.manage` (new) | Staff upload; may set `client_visible` |
| `PATCH /projects/{project}/files/{fileId}` | `portal.files.manage` | Toggle `client_visible` for the whole file (every version in the group; FIX-089) |
| `DELETE /projects/{project}/files/{fileId}` | `portal.files.manage` | Delete (soft delete + physical file removal) |
| `GET /projects/{project}/files/{fileId}/download` | `projects.view` | Stream the file |
| `GET /projects/{project}/portal-comments` · `POST /projects/{project}/portal-comments` | `projects.view` (replying needs no new key) | Read + reply in the same thread the client sees. A staff POST fires **no** staff notification |
| `DELETE /projects/{project}/portal-comments/{commentId}` | the author, or Owner/Admin | Moderation |
| `GET /projects/{project}/approvals` | `projects.view` | List + statuses |
| `POST /projects/{project}/approvals` | `portal.approvals.manage` (new) | Create a request (file / milestone / free text) |
| `DELETE /projects/{project}/approvals/{approvalId}` | `portal.approvals.manage` | Cancel a still-`pending` request (a responded one answers 422 `APPROVAL_ALREADY_RESPONDED`) |
| `GET /projects/{project}/history` | `projects.view` | The same composed feed, internal view |

On the internal side, every surface additionally requires the project to be visible to the calling staff member (`Project::isVisibleTo`, the DEC-016 matrix) — an invisible project answers 404.

## 4. Permissions & scope

- **Client** accounts are always pinned to the `client_id` of the membership bound to the token (the existing mechanism, unchanged). All portal accounts of **the same client record** see the same data — including comments and approvals: any of the client's accounts may respond to an approval, the first response wins, and `responded_by` records which account it was (decision Q12).
- A client never sees: the budget, internal comments (`task_comments`, client notes), hidden milestones/tasks, their own draft/cancelled projects, or anything of another client (404).
- **Staff**: internal project visibility is unchanged (`Project::scopeVisibleTo`). The internal Portal surfaces (files/approvals) additionally require the project to be visible to the caller.
- New permission keys (decision Q10): `portal.files.manage`, `portal.approvals.manage` — granted to Owner (implicitly, via `*`), Admin and Project Manager. Accountant / Sales Manager / Team Member do not hold them (they can still view and reply in the thread under `projects.view` when they can see the project).
- No tenant bypass is needed anywhere in this module: all queries go through `BelongsToAgency` as usual.

## 5. Notifications (implementing the two types reserved by DEC-026)

Created through `App\Support\Notifier` like every other event — two new type constants, `portal.comment` and `portal.approval_response`, plus the FE render cases (section 7). The Notifier's standing rules apply: recipients must hold an **active staff membership** in the agency, and the actor never notifies themselves.

| Type | Trigger | Recipients | Email? |
|---|---|---|---|
| `portal.comment` | A client writes a comment in a project thread | The project's manager + the project's staff members (except the actor) | No |
| `portal.approval_response` | A client responds to an approval request | The request's creator (`created_by`) + the project manager (except the actor; duplicates collapsed) | No |

`data` follows the existing convention — ids + display names only: `project_id`, `project_name`, `approval_id`, `approval_title`, `actor_name`, `decision` (for `portal.approval_response`). Clicking a notification in the FE leads to the internal project detail page (its Client Portal section).

**No email is sent to clients in the MVP.** Clients have no Portal inbox and the Notifier serves staff by design; a staff reply or a new approval request generates **no** client email in the MVP — the client sees what needs them on the dashboard (pending-approval count). Client email is a Phase 2 candidate (decision Q7). Neither new type belongs to the Notifier's email subset, so staff receive them in-app only.

## 6. Communication History — composed at read time

`GET .../history` merges three sources of that one project, newest first, paginated over the merged set:

- `portal_comments` → `comment` events (author + staff/client kind).
- `approval_requests` → `approval_requested` (at creation) and `approval_responded` (at response, with the decision).
- The project's **client-public** invoices: issued (sent) and fully paid → `invoice_issued` / `invoice_paid` events with id + invoice number + amount only, no line detail. Draft and cancelled invoices never appear.

No new table, no duplicated records. The Portal receives exactly these events (all of them are client-visible by construction); the internal side receives the same set — this is the history of the *exchange with the client*, not an internal audit log (an internal audit log is not part of the MVP).

## 7. FE surfaces (FE-023)

**Portal** (keeping the emerald Bento frosted-glass style of FE-018 / DEC-013, routes under `/portal`, through the existing BFF `portal-proxy`):

- Dashboard: a "Needs your approval" block (pending approvals, linking into the project), an unpaid-invoices block (total due + count, linking to the existing invoices page), and a "Recent files" block (5 newest, downloadable in place).
- Project detail: three blocks under the existing progress section — **Files** (list, download, client upload), **Discussion** (the thread + composer), **Approvals** (pending requests with Approve / Request Changes + comment box; answered requests show status + comment) — plus **History** (the composed feed). Progress/milestones/tasks render exactly what the API returns — the FE does not filter.
- i18n: the `Portal.*` namespace grows (files, discussion, approvals, history) in EN + VI like every other screen.

**Internal** (Sample A style of the main app, through the existing BFF):

- The project detail page gains a **"Client Portal"** section: `client_visible` toggles per milestone/task (via the existing PATCH endpoints), Files management (upload, hide/show, delete, download; a badge marking client uploads), Approvals (create form: pick a file/milestone or enter a title; status list; cancel pending), the Discussion thread (read + reply), and History (the same feed as the Portal).
- The notification bell adds render cases for `portal.comment` / `portal.approval_response` to the FE-021 switch + `Notifications.types.*` keys (EN/VI), deep-linking to the project detail page.

**Chủ dự án direction for the Portal UI (DEC-028)**: the Portal is the client-facing surface — clients perform few, simple operations, unlike the workspace — so presentation quality matters more than information density. FE-023 starts from design samples the chủ dự án approves before implementation (the project's established sample-first workflow), keeping the DEC-013 Sample C Bento emerald direction.

## 8. Testing (QA-008, after BE-011)

- PHPUnit: visibility filtering (hidden tasks/milestones vanish from the Portal list, detail **and** the progress denominator); draft/cancelled projects → Portal 404; client pinning (every new endpoint with another client's id → 404, including file download and approval respond).
- Uploads: over the size cap → 422; disallowed type → 422; mime/size stored from the real file; download by another client / by staff who cannot see the project → 404; a hidden staff file is invisible and undownloadable for the client.
- Comments: a client comment creates `portal.comment` for the project manager + members, and for no staff outside the project; a staff reply creates no staff notification.
- Approvals: the full lifecycle (create → pending → respond approved / changes_requested); a second response → 422; `changes_requested` without a comment → 422; the response creates `portal.approval_response` for the right recipients; a second account of the same client may respond while the request is still pending.
- History: correct chronological order when the three sources interleave; no internal event ever leaks to the Portal side.
- The suite stays green on SQLite **and** MySQL 8 (the standing BE standard); Vietnamese byte checks; no compiled views committed.

## 9. Decisions (DEC-028, approved as proposed on 2026-11-27)

- **Q1 — Visibility granularity**: a per-item `client_visible` flag on each milestone and task (default visible); Portal progress is computed over the visible subset. (Alternative rejected: one project-level switch — simpler, but it does not meet the scope and leaks internal workload through the progress denominator.)
- **Q2 — Draft/cancelled projects**: hidden from the Portal (this fixes an existing exposure). (Alternative rejected: a per-project `portal_visible` flag.)
- **Q3 — File sharing direction**: two-way (agency → client and client → agency) in one table, distinguished by `uploader_kind`. (Alternative rejected: agency → client only in the MVP.)
- **Q4 — File limits + storage**: private `local` disk, downloads stream through authorized endpoints; max **20 MB/file**; extension allowlist `pdf, doc, docx, xls, xlsx, ppt, pptx, zip, png, jpg, jpeg, txt, csv`; both limits in config. (Alternative rejected: S3 from day one — switching disks later is a config change.)
- **Q5 — Comment thread**: one single thread per project; per-file threads are Phase 2. (Alternative rejected: per-file threads in the MVP.)
- **Q6 — Approval outcomes**: Approve / Request Changes; the comment is **mandatory** for Request Changes and optional for Approve; a responded request is immutable. (Alternative rejected: optional comment for both.)
- **Q7 — Email to clients**: **none in the MVP** (staff still receive in-app notifications per section 5). (Alternative rejected: emailing clients on new approval requests and staff replies.)
- **Q8 — Communication History**: composed at read time from comments + approvals + public invoice events; no new table. (Alternative rejected: a dedicated activity table — already excluded by the scope.)
- **Q9 — Dashboard**: one aggregate endpoint `GET /portal/dashboard`. (Alternative rejected: the FE composing it from several endpoints.)
- **Q10 — New permission keys**: exactly two — `portal.files.manage` + `portal.approvals.manage` (Owner/Admin/Project Manager); replying in the thread needs only `projects.view` + project visibility. (Alternative rejected: reusing `projects.update` for everything.)
- **Q11 — Task split**: BE-011 (this contract) → QA-008 → FE-023 covering both the Portal and the internal surfaces in one FE task (acceptance still runs as two halves). (Alternative rejected: splitting FE-023 Portal / FE-024 internal.)
- **Q12 — Who on the client side may respond**: any portal account of the client record (first response wins, `responded_by` recorded). (Alternative rejected: a single designated approver account — the MVP has no such concept.)

## 10. Rollout & acceptance order

1. Chủ dự án approval of section 9 → **DEC-028** recorded + this contract published (in the BE-011 PR, following the DEC-026/WORKFLOW_CONTRACT precedent).
2. **BE-011**: migrations (2 columns + 3 tables), Portal API changes + additions, internal API, the 2 permission keys, the two Notifier types, PHPUnit tests. No FE in this PR.
3. **QA-008** (OpenCode): cross-review of BE-011 against section 8, including running the suite on MySQL 8.
4. **FE-023** (OpenCode FE): Portal + internal per section 7, starting from chủ dự án-approved design samples for the Portal; Muse reviews; Chủ dự án accepts visually.
5. End-to-end acceptance (Ubuntu/Linux, demo data): sign in as `client@demo.test` → the dashboard shows a pending approval + recent files; hide an internal task on the staff side → the Portal loses that task and the progress percent changes accordingly; the client uploads a file and staff see it in the project; the client comments → the staff bell (pm@/owner@) shows `portal.comment`; staff create an approval for the file → the client approves with a comment → staff receive `portal.approval_response`; History shows the full event feed in order.

## 11. File versions (AP-1, DEC-042, BE-033)

- `project_files` carries `version_group_id` + `version_number`; pre-existing rows were backfilled as version 1 of their own group (`version_group_id = id`). One logical file = one group; each upload of a new version is a new row in the group with the next number (soft-deleted numbers are never reused).
- The **current version** is derived at read time: the highest surviving `version_number` in the group. Deleting the newest version resurfaces the previous one; there is no stored current flag to drift.
- File lists (`GET /projects/{id}/files`, Portal twin, Portal dashboard recent files) return only current versions. On the Portal, "current" is computed among client-visible versions, so a hidden newer staff version never hides the latest visible one.
- History: `GET /projects/{id}/files/{fileId}/versions` (staff, `projects.view`) and the Portal twin return every surviving version newest first, each with `is_current_version`; Portal history is visibility-filtered and a hidden base file answers 404.
- Upload new version: `POST .../files/{fileId}/versions` with the same upload validation (20 MB, extension allowlist). Staff need `portal.files.manage`; the new version inherits the base version's `client_visible` unless explicitly sent. Clients may version only files their own side uploaded (agency files answer 404, mirroring delete).
- File payloads add `version_group_id`, `version_number`, `is_current_version`. Old versions download by id under the existing permission/visibility gates.
- Approvals pin a concrete version through the existing `file_id`; approval payloads add `file_version_number` (null for milestone/title requests).

## 12. Approval due dates + reminders (AP-2, DEC-042, BE-034)

- `approval_requests.due_date` is an optional plain date, set at creation (`POST /projects/{id}/approvals`) or moved/cleared afterwards (`PATCH /projects/{id}/approvals/{approvalId}`, `portal.approvals.manage`, pending only — a responded request answers 422 `APPROVAL_ALREADY_RESPONDED`). Moving the date resets both reminder stamps, so the new deadline gets its own reminders.
- Overdue is derived at read time, never stored: pending and `due_date` before today in the **agency timezone** (due today is not overdue). Approval payloads on both surfaces add `due_date` + `is_overdue`; Portal approval lists and the dashboard pending card sort soonest deadline first, no-deadline last.
- Reminders ride the daily `reminders:run` command: the client is emailed **one day before** the deadline and **once when overdue** — at most two emails per due date, claimed atomically through `reminder_due_sent_at`/`reminder_overdue_sent_at` so re-runs never resend. Recipients are the active Portal accounts of the project's client; the mail (`ApprovalReminderMail`) renders in each recipient's locale (vi/en) and links to the Portal approvals tab. This supersedes the MVP "no email to clients" stance (Q7) for approval reminders only, per the chủ dự án ruling of 2026-12-14. A send failure releases the claim for the next daily run and never breaks the reminder run or any business action.
- The staff creator receives the matching in-app notification (`reminder.approval_due` / `reminder.approval_overdue`) at each milestone, deduped per approval + milestone + due date.
- Lat 5 (BI-105, DEC-045) deadline history: creation pins `original_due_date` and `due_history_tracked_at`; every later move (PATCH accepts an optional `reason`, max 1000) writes an `approval_due_date_changes` row — old date, new date, reason, who moved it — in the same transaction as the move and the reminder-stamp reset. An extension is a move to a later date with an old date set; setting the first date or clearing one is a change, not an extension. Requests created before Lat 5 keep `original_due_date`/`due_history_tracked_at` null: moves from then on are recorded, but the original deadline stays unknown and is never back-filled.
- Lat 5 delivery batches: `delivery_batches` groups the files/versions/milestones of one hand-over send; every approval request belongs to one batch (`delivery_batch_id`). Sending accepts `delivery_batch_id` (existing batch of the same project; a foreign batch answers 422 `CROSS_TENANT_REFERENCE`, a missing one a validation error) or `batch_title` (new named batch); omitting both auto-creates one batch per send (settled default Q6). `GET /projects/{id}/delivery-batches` lists batches with derived status and counts behind project visibility; `POST` creates a named batch behind `portal.approvals.manage`. Batch status is derived at read time, never stored: `completed` only when every request is approved, `changes_requested` while any request is sent back (one file sent back keeps the whole batch incomplete), otherwise `pending`. Approval payloads on both surfaces add `original_due_date`, `history_tracked`, `extension_count`, `due_date_changes[]` and `delivery_batch {id, title, status, requests_count}`; legacy rows report `history_tracked: false` and `delivery_batch: null` instead of invented values. The staff approval list sorts pending first, then newest, matching the Portal order. FIX-096 list query: both approval lists accept `status` (`pending`/`approved`/`changes_requested`/`action_needed`; Workspace action-needed = sent back + overdue pending, Portal = pending), `delivery_batch_id` (batch of the same project or `none` for legacy unbatched; foreign batch 422), `search` (title or original file name), `sort` (`priority` default per surface, `due`, `newest`, `oldest`), `page`/`per_page` (1..100, out of range 422) and `group_by=batch` (pagination counts whole batches, never splits one; the unbatched group is last; batch headers carry whole-batch counts). Every response adds a top-level `summary` counting the whole project regardless of filters. `GET /portal/projects/{id}/delivery-batches` mirrors the staff batch list under client membership (foreign/draft/cancelled project 404); batch payloads add `is_auto` and per-status counts, and auto batches (`title: null`, `is_auto: true`) are labelled by sent date in the UI, never by internal id.

## 13. File comments (AP-3, DEC-042, BE-035)

- `portal_comments.file_id` is nullable: null keeps the per-project discussion thread, a value pins the comment to one concrete file version (AP-1), so feedback names the exact version it was written against. Image annotation stays out of scope; the project discussion tab stays hidden per the chủ dự án direction.
- Endpoints mirror each other: staff `GET|POST|PATCH|DELETE /v1/projects/{project}/files/{fileId}/comments[/{commentId}]` behind `projects.view` plus project visibility; Portal twins under `/v1/portal/projects/{projectId}/files/{fileId}/comments`, where a staff-hidden version answers 404 exactly like the file itself — clients comment only on versions they can see. There is no per-comment visibility flag: a staff comment on a hidden version is internal by construction.
- Editing is the author's alone on both surfaces. Deleting is the author, the Owner or an Admin on the staff side (the existing thread moderation rule) and own-comments-only for clients.
- The other side is notified: a client file comment raises the existing in-app `portal.comment` for the project manager + project members, its payload now carrying `file_id`, `file_name` and `file_version_number`; a staff comment on a client-visible version emails the client's active Portal accounts (`FileCommentMail`, recipient locale vi/en, Portal files link, send failure logged and never breaking the comment), while a hidden-version comment sends nothing.
- The composed history (§6) records file comments with `file_id`/`file_name`/`file_version_number`; the client feed filters out comments pinned to hidden versions. File payloads on both surfaces (lists, version history, dashboard recent files) carry `comments_count` for the FE-056 badge. Comment payloads carry `file_id` + `file_version_number`.

## 14. Payment download lock (AP-4, DEC-042, BE-036)

- `project_files.download_locked` (default off, so existing files are never locked retroactively) is armed per logical file: the staff file `PATCH /v1/projects/{project}/files/{fileId}` accepts `download_locked` alongside `client_visible` behind `portal.files.manage` (Owner/Admin/Project Manager) and applies it to every version in the group; a new version inherits the flag. There is no preview endpoint, so the client still sees the file row and its lock state — only the download is gated.
- The effective lock is derived at read time (`App\Support\DownloadLock`), never stored: it blocks the Portal download only while the project has an outstanding invoice — issued (stored status `sent`, which covers derived-overdue) with a positive balance due, so a partial payment keeps the lock closed. Draft and cancelled invoices never count. A project with no outstanding invoice, including one with no invoices at all, leaves an armed file downloadable (reason `no_outstanding_invoices`, or `payment_complete` once an invoice stands paid), so arming before invoicing is safe; issuing a new invoice afterwards closes the armed lock again. Paying the last balance opens it by itself — no state to flip.
- Blocked Portal downloads answer 403 `FILE_DOWNLOAD_LOCKED` (localized) with `error.details.outstanding_invoices` (`id`, `number`, `balance_due`, `currency`, `due_date`). Staff downloads never block, and a file the client uploaded is never locked against its own side.
- Switching the lock off while money is still owed is the manual unlock the chủ dự án ruled in; both directions write `workspace_audit_logs` (`project_file.download_locked` / `project_file.download_unlocked`, metadata carrying project, version group, a `manual` flag and the outstanding invoice numbers) inside the toggle transaction. The composed history (§6) surfaces `file_download_locked` / `file_download_unlocked` events with actor and file name on both surfaces.
- File payloads on both surfaces (lists, version history, dashboard recent files) carry `download_locked` plus `download_lock {armed, effective_locked, reason, outstanding_invoices}` with reason one of `not_locked`, `outstanding_invoices`, `payment_complete`, `no_outstanding_invoices`, so FE-057 can render the state and the invoices to pay without guessing.

## 15. Acceptance-record PDF (AP-5, DEC-042, BE-037)

- One responded approval request is one acceptance record (chủ dự án ruling): `GET /v1/projects/{project}/approvals/{approvalId}/record.pdf` behind `projects.view` + project visibility, Portal twin `GET /v1/portal/projects/{projectId}/approvals/{approvalId}/record.pdf` pinned to the client's own project. Both approved and changes-requested outcomes produce a record; a still-pending request answers 422 `APPROVAL_NOT_RESPONDED` (localized EN/VI) — there is no outcome to record yet. Cross-surface tokens stay refused as everywhere else.
- The PDF is generated on download by one shared builder (`App\Support\ApprovalRecordPdf`, the InvoicePdf discipline) and never stored — no migration, no record table, no electronic signature. It renders from the immutable approval history: agency name with its logo (data URI from the private disk, stored path never exposed) and brand colour (white/near-white brands keep dark ink, the server-side twin of the FE-053 guard), project, client, approval title/description, the pinned file with its version number (or the milestone), who requested it and when, the approval deadline when one was set, the decision, who responded and when, and the response comment.
- Language follows the downloader: account locale, then `Accept-Language`, then English (the `SetApiLocale` rule), with strings in `lang/{en,vi}/pdf.php` and a localized filename (`acceptance-record-{id}.pdf` / `bien-ban-nghiem-thu-{id}.pdf`). Every timestamp renders in the agency timezone, named on the record. The record names the file/version the client actually decided on even if staff later hide that file — it is a record of a past decision, not a file download, so the AP-4 download lock does not gate it.

## 16. Revision reasons + scope-change confirmation (Khoi B, DEC-048, FIX-097)

- Revision classification is staff-only. Only a `changes_requested` approval can be classified, with one or more reason codes (`client_change`, `agency_error`, `scope_addition`, `other`; `other` requires a note) and exactly one primary reason. Classification batches are append-only; revising requires `scope_changes.confirm` and a mandatory change reason. Unclassified sent-back rows form the Workspace queue (`status=unclassified` filter + summary count, listed first); the Portal list, summary and payloads never carry classification data.
- A scope change is its own record on a project, optionally linked to an approval request and creatable independently. Statuses: `draft`, `pending_client`, `agreed`, `rejected`, `cancelled`. `agreement_kind` records how agreement happened: `portal`, `off_portal` (recorded by staff with a mandatory confirmation source), or `internal` (agreed internally, never sent to the client).
- Sending a draft moves it to `pending_client`, emails every active Portal account of the client (recipient locale, deep link `?tab=scope-changes`) and shows it in the Portal scope-changes tab. The client confirms or rejects; rejection requires a note validated at the exact field, and the response claim is atomic — the losing response receives `SCOPE_CHANGE_ALREADY_RESPONDED`. The proposer and the project manager are notified in-app (`portal.scope_change_response`).
- The Portal sees only proposals actually sent to that client plus agreed off-Portal records. Drafts, cancelled drafts, internally agreed records, internal notes, confirmation sources and classification labels are never in Portal payloads. The client does see the budget delta of a proposal sent to them, because confirming it means confirming that impact.
- Permissions: `scope_changes.manage` (Owner/Admin/PM/Sales Manager) creates, edits drafts, sends, cancels drafts/pending and classifies; `scope_changes.confirm` (Owner/Admin) revises classifications, records off-Portal confirmation, marks internal agreement and cancels agreed records (reason mandatory). Money fields are cut at the API for roles without the finance gate. Tenant scope fails closed; cross-tenant ids answer 404.
- Every classification and scope-change action writes `WorkspaceAuditLog`; scope-change history is append-only.
