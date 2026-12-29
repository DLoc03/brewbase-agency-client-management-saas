<?php

use App\Models\Role;

/*
 * Permission map for internal roles (DEC-005).
 * Permissions are stable machine codes; the API enforces them, the UI only
 * hides/shows. The Agency Owner implicitly holds every permission.
 * Module-level permissions are added here as modules land.
 */
return [
    'permissions' => [
        'workspace.view',
        'workspace.settings.update',
        'workspace.transfer',
        'workspace.delete',
        'members.view',
        'members.manage',
        'roles.assign.admin',
        'roles.assign.others',
        // Client module (docs/CLIENT_CONTRACT.md).
        'clients.view',
        'clients.create',
        'clients.update',
        'clients.delete',
        'clients.notes.manage',
        'clients.portal_accounts.manage',
        // CRM module (docs/CRM_CONTRACT.md).
        'leads.view',
        'leads.create',
        'leads.update',
        'leads.delete',
        'leads.convert',
        'leads.notes.manage',
        'leads.activities.manage',
        // Project module (docs/PROJECT_CONTRACT.md, DEC-016).
        'projects.view',
        'projects.create',
        'projects.update',
        'projects.delete',
        'projects.members.manage',
        'milestones.manage',
        'tasks.create',
        'tasks.update',
        'tasks.delete',
        'tasks.comments.manage',
        // Team & Resource module (docs/TEAM_CONTRACT.md, DEC-017).
        'teams.view',
        'teams.create',
        'teams.update',
        'teams.delete',
        'teams.members.manage',
        'users.view',
        'users.update',
        'users.roles.manage',
        'users.activation',
        'invitations.manage',
        'workload.view',
        // Resource & Time module (docs/TIME_CONTRACT.md, DEC-041).
        'time.view',
        // RC-2 rates: PO ruling keeps cost rate Owner-only this
        // round, so no non-Owner role below holds these keys; the
        // Owner holds every permission implicitly.
        'time.rates.view',
        'time.rates.manage',
        // RC-5a backfill (BE-032): filling missing cost snapshots
        // exposes and writes salary-cost figures, so like the cost
        // rate it is Owner-only this round — no non-Owner role
        // below holds this key.
        'time.backfill',
        // RC-3 project expenses + profitability (DEC-041). The
        // profitability money block is Owner-only this round (it
        // contains cost-rate figures), so no non-Owner role holds
        // projects.profitability.view; PMs get hours only.
        'expenses.view',
        'expenses.manage',
        'projects.profitability.view',
        // Lat 2 project-detail layout (DEC-047): budget
        // reconciliation figures on the project payload. Owner,
        // Admin, Sales and Accountant hold it; PM/Member payloads
        // carry null money figures (server-side cut).
        'projects.finance.view',
        // Lat 2 internal time (BI-102): custom internal-activity
        // categories are managed by Owner/Admin; every staff role
        // records internal time under time.view.
        'time.activities.manage',
        // Lat 3 operating costs (BI-103): agency-level money is
        // Owner-only this round, like profit — no non-Owner role
        // below holds these keys, so ledger, BI operating profit,
        // drill-down and CSV all answer 403 for other roles.
        'operating_costs.view',
        'operating_costs.manage',
        // Lat 4 leave & capacity (BI-104): every staff member
        // records their own leave under time.view; confirming
        // leave, editing other members' records, holidays and
        // work schedules need leave.manage (Owner/Admin). PM sees
        // capacity and leave without money via workload.view.
        'leave.manage',
        // Finance & Billing module (docs/FINANCE_CONTRACT.md, DEC-019).
        'invoices.view',
        'invoices.create',
        'invoices.update',
        'invoices.send',
        'invoices.cancel',
        'invoices.delete',
        'invoices.pdf',
        'payments.manage',
        'agencies.payment-details.update',
        // Workspace Settings (docs/WORKSPACE_SETTINGS_CONTRACT.md, DEC-034 D1).
        'agencies.settings.manage',
        // Client Portal & Collaboration module (docs/PORTAL_CONTRACT.md, DEC-028 Q10).
        'portal.files.manage',
        'portal.approvals.manage',
        // Khoi B scope changes + revision reasons (FIX-097,
        // DEC-048): manage = classify first time, create/edit
        // drafts, send to the client, cancel proposals (Owner,
        // Admin, PM, Sales Manager — Sales keeps the client
        // relationship, so Sales classifies too). confirm =
        // revise a classification, cancel an agreed change,
        // record off-Portal / internal agreement (Owner, Admin).
        'scope_changes.manage',
        'scope_changes.confirm',
    ],

    'roles' => [
        Role::OWNER => ['*'],
        Role::ADMIN => [
            'workspace.view',
            'members.view',
            'members.manage',
            'roles.assign.others',
            // DEC-009.5: Admin manages clients but may NOT delete them.
            'clients.view',
            'clients.create',
            'clients.update',
            'clients.notes.manage',
            'clients.portal_accounts.manage',
            // DEC-014: Admin holds every leads.* permission, delete included.
            'leads.view',
            'leads.create',
            'leads.update',
            'leads.delete',
            'leads.convert',
            'leads.notes.manage',
            'leads.activities.manage',
            // DEC-016: Admin manages projects but may NOT delete them.
            'projects.view',
            'projects.create',
            'projects.update',
            'projects.members.manage',
            'milestones.manage',
            'tasks.create',
            'tasks.update',
            'tasks.delete',
            'tasks.comments.manage',
            // DEC-017: Admin runs teams/users/invitations; touching Admin
            // accounts or the Admin role stays Owner-only (controller level).
            'teams.view',
            'teams.create',
            'teams.update',
            'teams.delete',
            'teams.members.manage',
            'users.view',
            'users.update',
            'users.roles.manage',
            'users.activation',
            'invitations.manage',
            'workload.view',
            'time.view',
            'time.activities.manage',
            'leave.manage',
            'expenses.view',
            'expenses.manage',
            'projects.finance.view',
            // DEC-019: Admin runs Finance end to end except deleting
            // invoices (Owner-only, like clients/projects) and holds
            // the agency payment-details permission with the Owner.
            'invoices.view',
            'invoices.create',
            'invoices.update',
            'invoices.send',
            'invoices.cancel',
            'invoices.pdf',
            'payments.manage',
            'agencies.payment-details.update',
            // DEC-034 D1: Admin manages workspace settings with the Owner.
            'agencies.settings.manage',
            // DEC-028 Q10: Admin manages the Portal surfaces too.
            'portal.files.manage',
            'portal.approvals.manage',
            // DEC-048: Admin manages and confirms scope changes.
            'scope_changes.manage',
            'scope_changes.confirm',
        ],
        Role::SALES_MANAGER => [
            'workspace.view',
            // DEC-009.2: sales scope is the whole agency in the MVP.
            'clients.view',
            'clients.create',
            'clients.update',
            'clients.notes.manage',
            'clients.portal_accounts.manage',
            // DEC-014: Sales runs the pipeline but may NOT delete leads.
            'leads.view',
            'leads.create',
            'leads.update',
            'leads.convert',
            'leads.notes.manage',
            'leads.activities.manage',
            // DEC-016: Sales is view-only on projects (handover visibility).
            'projects.view',
            // DEC-017: directory lookups only.
            'teams.view',
            'users.view',
            'time.view',
            // DEC-019: Sales is view-only on Finance (no creating,
            // no payments) but may export the PDF for handovers.
            'invoices.view',
            'invoices.pdf',
            'projects.finance.view',
            // DEC-048: Sales classifies revision reasons and
            // proposes scope changes; confirming stays Owner/Admin.
            'scope_changes.manage',
        ],
        Role::PROJECT_MANAGER => [
            'workspace.view', 'clients.view', 'leads.view',
            // DEC-016: PM runs projects end to end except deleting them.
            'projects.view',
            'projects.create',
            'projects.update',
            'projects.members.manage',
            'milestones.manage',
            'tasks.create',
            'tasks.update',
            'tasks.delete',
            'tasks.comments.manage',
            // DEC-017: PM builds teams for their projects but may not
            // delete teams or administer accounts.
            'teams.view',
            'teams.create',
            'teams.update',
            'teams.members.manage',
            'users.view',
            'workload.view',
            'time.view',
            'expenses.view',
            'expenses.manage',
            // DEC-019: PM is view-only on Finance, PDF export included.
            'invoices.view',
            'invoices.pdf',
            // DEC-028 Q10: PM runs the client-facing Portal surfaces.
            'portal.files.manage',
            'portal.approvals.manage',
            // DEC-048: PM classifies and proposes scope changes;
            // money stays cut (no projects.finance.view).
            'scope_changes.manage',
        ],
        // DEC-009.3: Team Members hold no clients.* permission in the MVP.
        // DEC-014: and no leads.* permission either.
        Role::TEAM_MEMBER => [
            'workspace.view',
            // DEC-016: Team Member views only projects they participate
            // in (scoped in the API layer) and updates only tasks
            // assigned to them (enforced in the controllers).
            'projects.view',
            'tasks.update',
            'tasks.comments.manage',
            // DEC-017: own teams + directory + own workload row (the API
            // layer scopes all three).
            'teams.view',
            'users.view',
            'workload.view',
            'time.view',
        ],
        // DEC-019: the Accountant runs Finance (create/update/send/
        // cancel invoices, record payments) but may not delete
        // invoices (Owner-only) nor edit agency payment details.
        Role::ACCOUNTANT => [
            'workspace.view', 'clients.view', 'leads.view', 'projects.view', 'teams.view', 'users.view', 'time.view',
            'expenses.view',
            'expenses.manage',
            'invoices.view',
            'invoices.create',
            'invoices.update',
            'invoices.send',
            'invoices.cancel',
            'invoices.pdf',
            'payments.manage',
            'projects.finance.view',
        ],
    ],
];
