<?php

use App\Http\Controllers\Api\AgencyPaymentDetailsController;
use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BiApprovalController;
use App\Http\Controllers\Api\BiController;
use App\Http\Controllers\Api\BiProductivityController;
use App\Http\Controllers\Api\CapacityController;
use App\Http\Controllers\Api\ClientContactController;
use App\Http\Controllers\Api\ClientController;
use App\Http\Controllers\Api\ClientNoteController;
use App\Http\Controllers\Api\ClientPortalAccountController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\InternalActivityController;
use App\Http\Controllers\Api\InvitationController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\LeadActivityController;
use App\Http\Controllers\Api\LeadContactController;
use App\Http\Controllers\Api\LeadController;
use App\Http\Controllers\Api\LeadNoteController;
use App\Http\Controllers\Api\LeaveController;
use App\Http\Controllers\Api\MemberRateController;
use App\Http\Controllers\Api\MilestoneController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OperatingCostController;
use App\Http\Controllers\Api\OwnershipController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\PlatformAccountController;
use App\Http\Controllers\Api\PlatformAgencyController;
use App\Http\Controllers\Api\PlatformAuditLogController;
use App\Http\Controllers\Api\PlatformAuthController;
use App\Http\Controllers\Api\PlatformOverviewController;
use App\Http\Controllers\Api\PlatformUserController;
use App\Http\Controllers\Api\PortalAgencyLogoController;
use App\Http\Controllers\Api\PortalApprovalController;
use App\Http\Controllers\Api\PortalScopeChangeController;
use App\Http\Controllers\Api\PortalAuthController;
use App\Http\Controllers\Api\PortalCommentController;
use App\Http\Controllers\Api\PortalDashboardController;
use App\Http\Controllers\Api\PortalHistoryController;
use App\Http\Controllers\Api\PortalInvoiceController;
use App\Http\Controllers\Api\PortalPaymentQrController;
use App\Http\Controllers\Api\PortalProjectController;
use App\Http\Controllers\Api\PortalProjectFileController;
use App\Http\Controllers\Api\ProjectApprovalController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\ProjectExpenseController;
use App\Http\Controllers\Api\ProjectFileController;
use App\Http\Controllers\Api\ProjectHistoryController;
use App\Http\Controllers\Api\ProjectMemberController;
use App\Http\Controllers\Api\ProjectPortalCommentController;
use App\Http\Controllers\Api\ProjectProfitabilityController;
use App\Http\Controllers\Api\ProjectScopeChangeController;
use App\Http\Controllers\Api\RevisionClassificationController;
use App\Http\Controllers\Api\ProjectTeamController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\RoleController;
use App\Http\Controllers\Api\TagController;
use App\Http\Controllers\Api\TaskChecklistController;
use App\Http\Controllers\Api\TaskCollaboratorController;
use App\Http\Controllers\Api\TaskCommentController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Controllers\Api\TeamController;
use App\Http\Controllers\Api\TeamMemberController;
use App\Http\Controllers\Api\TimeCostBackfillController;
use App\Http\Controllers\Api\TimeEntryController;
use App\Http\Controllers\Api\TimeToBillingController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\WorkloadController;
use App\Http\Controllers\Api\WorkScheduleController;
use App\Http\Controllers\Api\WorkspaceSettingsController;
use Illuminate\Support\Facades\Route;

Route::get('/v1/health', HealthController::class);

// Platform Console (BE-022, DEC-040, docs/PLATFORM_CONTRACT.md) — a
// dedicated realm behind the `platform` guard: platform accounts hold
// no membership, so no tenant middleware applies; the guard's provider
// check rejects internal/Portal tokens with 401. Inside the realm every
// non-auth route declares its `platform.*` permission (default-deny: a
// route without a permission declaration does not belong here).
Route::prefix('v1/platform')->group(function () {
    Route::post('/auth/login', [PlatformAuthController::class, 'login'])->middleware('throttle:5,1');

    Route::middleware(['auth:platform', 'ability:platform', 'platform.active'])->group(function () {
        Route::post('/auth/logout', [PlatformAuthController::class, 'logout']);
        Route::get('/auth/me', [PlatformAuthController::class, 'me']);
        Route::post('/auth/change-password', [PlatformAuthController::class, 'changePassword']);
        // FE-053: own profile picture (identity-level, no permission
        // key — every platform account manages only its own avatar).
        Route::post('/auth/avatar', [PlatformAuthController::class, 'uploadAvatar']);
        Route::delete('/auth/avatar', [PlatformAuthController::class, 'destroyAvatar']);
        Route::get('/auth/avatar', [PlatformAuthController::class, 'showAvatar']);

        Route::get('/overview', [PlatformOverviewController::class, 'index'])
            ->middleware('permission:platform.overview.view');
        Route::get('/agencies', [PlatformAgencyController::class, 'index'])
            ->middleware('permission:platform.agencies.view');
        Route::post('/agencies', [PlatformAgencyController::class, 'store'])
            ->middleware('permission:platform.agencies.create');
        Route::get('/agencies/{agencyId}', [PlatformAgencyController::class, 'show'])
            ->middleware('permission:platform.agencies.view');
        Route::patch('/agencies/{agencyId}', [PlatformAgencyController::class, 'update'])
            ->middleware('permission:platform.agencies.update');
        Route::post('/agencies/{agencyId}/lock', [PlatformAgencyController::class, 'lock'])
            ->middleware('permission:platform.agencies.lock');
        Route::post('/agencies/{agencyId}/unlock', [PlatformAgencyController::class, 'unlock'])
            ->middleware('permission:platform.agencies.lock');
        Route::delete('/agencies/{agencyId}', [PlatformAgencyController::class, 'destroy'])
            ->middleware('permission:platform.agencies.delete');
        Route::get('/audit-logs', [PlatformAuditLogController::class, 'index'])
            ->middleware('permission:platform.audit.view');
        Route::get('/users', [PlatformUserController::class, 'index'])
            ->middleware('permission:platform.users.view');
        Route::get('/users/{userId}', [PlatformUserController::class, 'show'])
            ->middleware('permission:platform.users.view');
        Route::get('/users/{userId}/avatar', [PlatformUserController::class, 'showAvatar'])
            ->middleware('permission:platform.users.view');
        Route::post('/users/{userId}/deactivate', [PlatformUserController::class, 'deactivate'])
            ->middleware('permission:platform.users.deactivate');
        Route::post('/users/{userId}/reactivate', [PlatformUserController::class, 'reactivate'])
            ->middleware('permission:platform.users.deactivate');
        Route::get('/accounts', [PlatformAccountController::class, 'index'])
            ->middleware('permission:platform.accounts.manage');
        Route::get('/accounts/{accountId}/avatar', [PlatformAccountController::class, 'showAvatar'])
            ->middleware('permission:platform.accounts.manage');
        Route::post('/accounts', [PlatformAccountController::class, 'store'])
            ->middleware('permission:platform.accounts.manage');
        Route::patch('/accounts/{accountId}', [PlatformAccountController::class, 'update'])
            ->middleware('permission:platform.accounts.manage');
        Route::post('/accounts/{accountId}/deactivate', [PlatformAccountController::class, 'deactivate'])
            ->middleware('permission:platform.accounts.manage');
        Route::post('/accounts/{accountId}/reactivate', [PlatformAccountController::class, 'reactivate'])
            ->middleware('permission:platform.accounts.manage');
    });
});

// Internal app auth — tokens carry the `app` ability (docs/AUTH_CONTRACT.md).
Route::prefix('v1/auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:5,1');

    Route::post('/select-agency', [AuthController::class, 'selectAgency'])
        ->middleware(['auth:sanctum', 'ability:select']);
    Route::post('/switch-agency', [AuthController::class, 'switchAgency'])
        ->middleware(['auth:sanctum', 'abilities:app,portal']);
    Route::get('/memberships', [AuthController::class, 'memberships'])
        ->middleware('auth:sanctum');

    Route::middleware(['auth:sanctum', 'ability:app'])->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        // Identity-level (BE-013): locale belongs to the identity, so
        // no tenant context — same placement as logout.
        Route::patch('/profile', [AuthController::class, 'updateProfile']);
        // Identity-level (FE-053): own profile picture, Portal mirror.
        Route::post('/avatar', [AuthController::class, 'uploadAvatar']);
        Route::delete('/avatar', [AuthController::class, 'destroyAvatar']);
        Route::get('/avatar', [AuthController::class, 'showAvatar']);
        Route::get('/me', [AuthController::class, 'me'])->middleware('tenant');
        Route::post('/change-password', [AuthController::class, 'changePassword'])->middleware('tenant');
    });
});

// Client Portal auth — separate account type, `portal` ability only.
Route::prefix('v1/portal/auth')->group(function () {
    Route::post('/login', [PortalAuthController::class, 'login'])->middleware('throttle:5,1');
    Route::post('/forgot-password', [PortalAuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
    Route::post('/reset-password', [PortalAuthController::class, 'resetPassword'])->middleware('throttle:5,1');

    Route::post('/select-agency', [PortalAuthController::class, 'selectAgency'])
        ->middleware(['auth:sanctum', 'ability:select']);
    Route::post('/switch-agency', [PortalAuthController::class, 'switchAgency'])
        ->middleware(['auth:sanctum', 'ability:portal']);

    Route::middleware(['auth:sanctum', 'ability:portal'])->group(function () {
        Route::post('/logout', [PortalAuthController::class, 'logout']);
        // Identity-level (BE-013): Portal mirror of PATCH /auth/profile.
        Route::patch('/profile', [PortalAuthController::class, 'updateProfile']);
        // Identity-level (FE-052): own profile picture upload/remove/stream.
        Route::post('/avatar', [PortalAuthController::class, 'uploadAvatar']);
        Route::delete('/avatar', [PortalAuthController::class, 'destroyAvatar']);
        Route::get('/avatar', [PortalAuthController::class, 'showAvatar']);
        Route::get('/me', [PortalAuthController::class, 'me'])->middleware('tenant');
        // BE-018 (DEC-035, D3): mirrors the staff change-password
        // route, tenant middleware included.
        Route::post('/change-password', [PortalAuthController::class, 'changePassword'])->middleware('tenant');
    });
});

// Invitation acceptance is public: the emailed token is the credential
// (docs/TEAM_CONTRACT.md section 4).
Route::post('/v1/invitations/accept', [InvitationController::class, 'accept'])->middleware('throttle:10,1');
Route::get('/v1/invitations/preview', [InvitationController::class, 'preview'])->middleware('throttle:30,1');

// Client module (docs/CLIENT_CONTRACT.md) — internal app only, RBAC
// permissions enforced per route; tenancy via the BelongsToAgency scope.
Route::prefix('v1')->middleware(['auth:sanctum', 'ability:app', 'tenant'])->group(function () {
    Route::get('/clients', [ClientController::class, 'index'])->middleware('permission:clients.view');
    Route::post('/clients', [ClientController::class, 'store'])->middleware('permission:clients.create');
    Route::get('/clients/{client}', [ClientController::class, 'show'])->middleware('permission:clients.view');
    Route::patch('/clients/{client}', [ClientController::class, 'update'])->middleware('permission:clients.update');
    Route::delete('/clients/{client}', [ClientController::class, 'destroy'])->middleware('permission:clients.delete');

    Route::get('/clients/{client}/contacts', [ClientContactController::class, 'index'])->middleware('permission:clients.view');
    Route::post('/clients/{client}/contacts', [ClientContactController::class, 'store'])->middleware('permission:clients.update');
    Route::patch('/clients/{client}/contacts/{contactId}', [ClientContactController::class, 'update'])->middleware('permission:clients.update');
    Route::delete('/clients/{client}/contacts/{contactId}', [ClientContactController::class, 'destroy'])->middleware('permission:clients.update');

    Route::get('/clients/{client}/notes', [ClientNoteController::class, 'index'])->middleware('permission:clients.view');
    Route::post('/clients/{client}/notes', [ClientNoteController::class, 'store'])->middleware('permission:clients.notes.manage');
    Route::delete('/clients/{client}/notes/{noteId}', [ClientNoteController::class, 'destroy'])->middleware('permission:clients.notes.manage');

    Route::get('/clients/{client}/portal-accounts', [ClientPortalAccountController::class, 'index'])->middleware('permission:clients.view');
    Route::post('/clients/{client}/portal-accounts', [ClientPortalAccountController::class, 'store'])->middleware('permission:clients.portal_accounts.manage');
    Route::patch('/clients/{client}/portal-accounts/{accountId}', [ClientPortalAccountController::class, 'update'])->middleware('permission:clients.portal_accounts.manage');

    Route::get('/tags', [TagController::class, 'index'])->middleware('permission:clients.view');
    Route::post('/tags', [TagController::class, 'store'])->middleware('permission:clients.create');
});

// CRM module (docs/CRM_CONTRACT.md) — same tenancy and permission model.
// The fixed-path routes (pipeline-summary, lead-activities/due) are
// registered before /leads/{lead} so they are not swallowed by binding.
Route::prefix('v1')->middleware(['auth:sanctum', 'ability:app', 'tenant'])->group(function () {
    Route::get('/leads/pipeline-summary', [LeadController::class, 'pipelineSummary'])->middleware('permission:leads.view');
    Route::get('/lead-activities/due', [LeadActivityController::class, 'due'])->middleware('permission:leads.view');

    Route::get('/leads', [LeadController::class, 'index'])->middleware('permission:leads.view');
    Route::post('/leads', [LeadController::class, 'store'])->middleware('permission:leads.create');
    Route::get('/leads/{lead}', [LeadController::class, 'show'])->middleware('permission:leads.view');
    Route::patch('/leads/{lead}', [LeadController::class, 'update'])->middleware('permission:leads.update');
    Route::delete('/leads/{lead}', [LeadController::class, 'destroy'])->middleware('permission:leads.delete');
    Route::post('/leads/{lead}/convert', [LeadController::class, 'convert'])->middleware('permission:leads.convert');

    Route::get('/leads/{lead}/contacts', [LeadContactController::class, 'index'])->middleware('permission:leads.view');
    Route::post('/leads/{lead}/contacts', [LeadContactController::class, 'store'])->middleware('permission:leads.update');
    Route::patch('/leads/{lead}/contacts/{contactId}', [LeadContactController::class, 'update'])->middleware('permission:leads.update');
    Route::delete('/leads/{lead}/contacts/{contactId}', [LeadContactController::class, 'destroy'])->middleware('permission:leads.update');

    Route::get('/leads/{lead}/notes', [LeadNoteController::class, 'index'])->middleware('permission:leads.view');
    Route::post('/leads/{lead}/notes', [LeadNoteController::class, 'store'])->middleware('permission:leads.notes.manage');
    Route::delete('/leads/{lead}/notes/{noteId}', [LeadNoteController::class, 'destroy'])->middleware('permission:leads.notes.manage');

    Route::get('/leads/{lead}/activities', [LeadActivityController::class, 'index'])->middleware('permission:leads.view');
    Route::post('/leads/{lead}/activities', [LeadActivityController::class, 'store'])->middleware('permission:leads.activities.manage');
    Route::patch('/leads/{lead}/activities/{activityId}', [LeadActivityController::class, 'update'])->middleware('permission:leads.activities.manage');
    Route::delete('/leads/{lead}/activities/{activityId}', [LeadActivityController::class, 'destroy'])->middleware('permission:leads.activities.manage');
});

// Project module (docs/PROJECT_CONTRACT.md, DEC-016) — same tenancy and
// permission model. The fixed-path route /tasks/due is registered before
// /tasks/{task} so it is not swallowed by binding.
Route::prefix('v1')->middleware(['auth:sanctum', 'ability:app', 'tenant'])->group(function () {
    Route::get('/projects', [ProjectController::class, 'index'])->middleware('permission:projects.view');
    Route::post('/projects', [ProjectController::class, 'store'])->middleware('permission:projects.create');
    Route::get('/projects/{project}', [ProjectController::class, 'show'])->middleware('permission:projects.view');
    Route::patch('/projects/{project}', [ProjectController::class, 'update'])->middleware('permission:projects.update');
    Route::delete('/projects/{project}', [ProjectController::class, 'destroy'])->middleware('permission:projects.delete');
    Route::get('/projects/{project}/estimate-history', [ProjectController::class, 'estimateHistory'])->middleware('permission:projects.view');
    Route::get('/projects/{project}/timeline', [ProjectController::class, 'timeline'])->middleware('permission:projects.view');

    Route::get('/projects/{project}/members', [ProjectMemberController::class, 'index'])->middleware('permission:projects.view');
    Route::post('/projects/{project}/members', [ProjectMemberController::class, 'store'])->middleware('permission:projects.members.manage');
    Route::delete('/projects/{project}/members/{userId}', [ProjectMemberController::class, 'destroy'])->middleware('permission:projects.members.manage');

    Route::get('/projects/{project}/milestones', [MilestoneController::class, 'index'])->middleware('permission:projects.view');
    Route::post('/projects/{project}/milestones', [MilestoneController::class, 'store'])->middleware('permission:milestones.manage');
    Route::patch('/projects/{project}/milestones/{milestoneId}', [MilestoneController::class, 'update'])->middleware('permission:milestones.manage');
    Route::delete('/projects/{project}/milestones/{milestoneId}', [MilestoneController::class, 'destroy'])->middleware('permission:milestones.manage');

    Route::get('/projects/{project}/tasks', [TaskController::class, 'index'])->middleware('permission:projects.view');
    Route::post('/projects/{project}/tasks', [TaskController::class, 'store'])->middleware('permission:tasks.create');

    Route::get('/tasks/due', [TaskController::class, 'due'])->middleware('permission:projects.view');
    Route::get('/tasks/{task}', [TaskController::class, 'show'])->middleware('permission:projects.view');
    Route::patch('/tasks/{task}', [TaskController::class, 'update'])->middleware('permission:tasks.update');
    Route::delete('/tasks/{task}', [TaskController::class, 'destroy'])->middleware('permission:tasks.delete');

    // DEC-043: collaborators follow a task; managing the list is a
    // task update guarded by the DEC-027 action rule in-controller.
    Route::post('/tasks/{task}/collaborators', [TaskCollaboratorController::class, 'store'])->middleware('permission:tasks.update');
    Route::delete('/tasks/{task}/collaborators/{userId}', [TaskCollaboratorController::class, 'destroy'])->middleware('permission:tasks.update');

    Route::get('/tasks/{task}/comments', [TaskCommentController::class, 'index'])->middleware('permission:projects.view');
    Route::post('/tasks/{task}/comments', [TaskCommentController::class, 'store'])->middleware('permission:tasks.comments.manage');
    Route::delete('/tasks/{task}/comments/{commentId}', [TaskCommentController::class, 'destroy'])->middleware('permission:tasks.comments.manage');

    Route::get('/tasks/{task}/checklist', [TaskChecklistController::class, 'index'])->middleware('permission:projects.view');
    Route::post('/tasks/{task}/checklist', [TaskChecklistController::class, 'store'])->middleware('permission:tasks.update');
    Route::patch('/tasks/{task}/checklist/{itemId}', [TaskChecklistController::class, 'update'])->middleware('permission:tasks.update');
    Route::delete('/tasks/{task}/checklist/{itemId}', [TaskChecklistController::class, 'destroy'])->middleware('permission:tasks.update');

    // Client Portal & Collaboration surfaces, internal side
    // (docs/PORTAL_CONTRACT.md section 3.2, DEC-028): file sharing,
    // the Portal discussion thread, approval requests and the
    // composed communication history of a project.
    Route::get('/projects/{project}/files', [ProjectFileController::class, 'index'])->middleware('permission:projects.view');
    Route::post('/projects/{project}/files', [ProjectFileController::class, 'store'])->middleware('permission:portal.files.manage');
    Route::patch('/projects/{project}/files/{fileId}', [ProjectFileController::class, 'update'])->middleware('permission:portal.files.manage');
    Route::delete('/projects/{project}/files/{fileId}', [ProjectFileController::class, 'destroy'])->middleware('permission:portal.files.manage');
    Route::get('/projects/{project}/files/{fileId}/download', [ProjectFileController::class, 'download'])->middleware('permission:projects.view');
    Route::get('/projects/{project}/files/{fileId}/versions', [ProjectFileController::class, 'versions'])->middleware('permission:projects.view');
    Route::post('/projects/{project}/files/{fileId}/versions', [ProjectFileController::class, 'storeVersion'])->middleware('permission:portal.files.manage');

    Route::get('/projects/{project}/portal-comments', [ProjectPortalCommentController::class, 'index'])->middleware('permission:projects.view');
    Route::post('/projects/{project}/portal-comments', [ProjectPortalCommentController::class, 'store'])->middleware('permission:projects.view');
    Route::delete('/projects/{project}/portal-comments/{commentId}', [ProjectPortalCommentController::class, 'destroy'])->middleware('permission:projects.view');
    // AP-3 file comments (DEC-042): pinned to one concrete version.
    Route::get('/projects/{project}/files/{fileId}/comments', [ProjectPortalCommentController::class, 'indexForFile'])->middleware('permission:projects.view');
    Route::post('/projects/{project}/files/{fileId}/comments', [ProjectPortalCommentController::class, 'storeForFile'])->middleware('permission:projects.view');
    Route::patch('/projects/{project}/files/{fileId}/comments/{commentId}', [ProjectPortalCommentController::class, 'updateForFile'])->middleware('permission:projects.view');
    Route::delete('/projects/{project}/files/{fileId}/comments/{commentId}', [ProjectPortalCommentController::class, 'destroyForFile'])->middleware('permission:projects.view');

    Route::get('/projects/{project}/approvals', [ProjectApprovalController::class, 'index'])->middleware('permission:projects.view');
    // Lat 5 (BI-105): delivery batches — list for the batch picker
    // (project visibility), create behind portal.approvals.manage
    // like sending an approval itself.
    Route::get('/projects/{project}/delivery-batches', [ProjectApprovalController::class, 'batches'])->middleware('permission:projects.view');
    Route::post('/projects/{project}/delivery-batches', [ProjectApprovalController::class, 'storeBatch'])->middleware('permission:portal.approvals.manage');
    Route::post('/projects/{project}/approvals', [ProjectApprovalController::class, 'store'])->middleware('permission:portal.approvals.manage');
    Route::patch('/projects/{project}/approvals/{approvalId}', [ProjectApprovalController::class, 'update'])->middleware('permission:portal.approvals.manage');
    Route::delete('/projects/{project}/approvals/{approvalId}', [ProjectApprovalController::class, 'destroy'])->middleware('permission:portal.approvals.manage');
    // AP-5 acceptance-record PDF (DEC-042): responded requests only.
    Route::get('/projects/{project}/approvals/{approvalId}/record.pdf', [ProjectApprovalController::class, 'record'])->middleware('permission:projects.view');

    // Khoi B (FIX-097, DEC-048): revision-reason classification +
    // scope changes. Reading follows project visibility; writing
    // follows scope_changes.manage, confirming scope_changes.confirm
    // (checked in-controller where the state decides which applies).
    Route::get('/approvals/unclassified', [RevisionClassificationController::class, 'unclassified'])->middleware('permission:projects.view');
    Route::get('/projects/{project}/approvals/{approvalId}/classification', [RevisionClassificationController::class, 'show'])->middleware('permission:projects.view');
    Route::get('/projects/{project}/approvals/{approvalId}/classification-history', [RevisionClassificationController::class, 'history'])->middleware('permission:projects.view');
    Route::post('/projects/{project}/approvals/{approvalId}/classification', [RevisionClassificationController::class, 'store'])->middleware('permission:scope_changes.manage');
    Route::get('/projects/{project}/scope-changes', [ProjectScopeChangeController::class, 'index'])->middleware('permission:projects.view');
    Route::post('/projects/{project}/scope-changes', [ProjectScopeChangeController::class, 'store'])->middleware('permission:scope_changes.manage');
    Route::get('/projects/{project}/scope-changes/{scopeChangeId}', [ProjectScopeChangeController::class, 'show'])->middleware('permission:projects.view');
    Route::patch('/projects/{project}/scope-changes/{scopeChangeId}', [ProjectScopeChangeController::class, 'update'])->middleware('permission:scope_changes.manage');
    Route::post('/projects/{project}/scope-changes/{scopeChangeId}/send', [ProjectScopeChangeController::class, 'send'])->middleware('permission:scope_changes.manage');
    Route::post('/projects/{project}/scope-changes/{scopeChangeId}/cancel', [ProjectScopeChangeController::class, 'cancel'])->middleware('permission:scope_changes.manage');
    Route::post('/projects/{project}/scope-changes/{scopeChangeId}/agree-internal', [ProjectScopeChangeController::class, 'agreeInternal'])->middleware('permission:scope_changes.confirm');
    Route::post('/projects/{project}/scope-changes/{scopeChangeId}/agree-off-portal', [ProjectScopeChangeController::class, 'agreeOffPortal'])->middleware('permission:scope_changes.confirm');

    Route::get('/projects/{project}/history', [ProjectHistoryController::class, 'show'])->middleware('permission:projects.view');
    // Team & Resource module (docs/TEAM_CONTRACT.md, DEC-017).
    Route::get('/teams', [TeamController::class, 'index'])->middleware('permission:teams.view');
    Route::post('/teams', [TeamController::class, 'store'])->middleware('permission:teams.create');
    Route::get('/teams/{team}', [TeamController::class, 'show'])->middleware('permission:teams.view');
    Route::patch('/teams/{team}', [TeamController::class, 'update'])->middleware('permission:teams.update');
    Route::delete('/teams/{team}', [TeamController::class, 'destroy'])->middleware('permission:teams.delete');
    Route::post('/teams/{team}/members', [TeamMemberController::class, 'store'])->middleware('permission:teams.members.manage');
    Route::delete('/teams/{team}/members/{userId}', [TeamMemberController::class, 'destroy'])->middleware('permission:teams.members.manage');

    // BE-014: roles catalogue. No `permission:` middleware — access needs
    // EITHER invitations.manage OR users.roles.manage, which the single-key
    // middleware cannot express; RoleController enforces it instead.
    Route::get('/roles', [RoleController::class, 'index']);

    Route::get('/users', [UserController::class, 'index'])->middleware('permission:users.view');
    Route::get('/users/{user}', [UserController::class, 'show'])->middleware('permission:users.view');
    // FE-059: fellow member avatar stream (same-agency pinned in
    // the controller); no extra permission — avatars show wherever
    // a member name already shows.
    Route::get('/users/{userId}/avatar', [UserController::class, 'showAvatar']);
    Route::patch('/users/{user}', [UserController::class, 'update'])->middleware('permission:users.update');
    Route::put('/users/{user}/roles', [UserController::class, 'updateRoles'])->middleware('permission:users.roles.manage');
    Route::post('/ownership/transfer', [OwnershipController::class, 'transfer']);
    Route::patch('/users/{user}/activation', [UserController::class, 'activation'])->middleware('permission:users.activation');

    Route::get('/invitations', [InvitationController::class, 'index'])->middleware('permission:invitations.manage');
    Route::post('/invitations', [InvitationController::class, 'store'])->middleware('permission:invitations.manage');
    Route::post('/invitations/{invitation}/resend', [InvitationController::class, 'resend'])->middleware('permission:invitations.manage');
    Route::delete('/invitations/{invitation}', [InvitationController::class, 'destroy'])->middleware('permission:invitations.manage');

    Route::post('/projects/{project}/teams', [ProjectTeamController::class, 'store'])->middleware('permission:projects.update');
    Route::delete('/projects/{project}/teams/{team}', [ProjectTeamController::class, 'destroy'])->middleware('permission:projects.update');

    Route::get('/workload', [WorkloadController::class, 'index'])->middleware('permission:workload.view');

    // Resource & Time module (docs/TIME_CONTRACT.md, DEC-041 RC-1):
    // manual time entries; scope (own vs whole team) is decided in
    // the controller by role, like workload.
    // Lat 2 (BI-102): internal-activity catalogue. Declared before
    // /time-entries/{timeEntry} so the literal segment wins.
    Route::get('/time-entries/internal-activities', [InternalActivityController::class, 'index'])->middleware('permission:time.view');
    Route::post('/time-entries/internal-activities', [InternalActivityController::class, 'store'])->middleware('permission:time.activities.manage');
    Route::patch('/time-entries/internal-activities/{category}', [InternalActivityController::class, 'update'])->middleware('permission:time.activities.manage');
    Route::get('/time-entries', [TimeEntryController::class, 'index'])->middleware('permission:time.view');
    Route::post('/time-entries', [TimeEntryController::class, 'store'])->middleware('permission:time.view');
    Route::get('/time-entries/{timeEntry}', [TimeEntryController::class, 'show'])->middleware('permission:time.view');
    Route::patch('/time-entries/{timeEntry}', [TimeEntryController::class, 'update'])->middleware('permission:time.view');
    Route::delete('/time-entries/{timeEntry}', [TimeEntryController::class, 'destroy'])->middleware('permission:time.view');

    // RC-2 (BE-029): member rates are Owner-only this round — the
    // time.rates.* permissions are held by no non-Owner role.
    // Weekly capacity reuses the workload permission and scope.
    Route::get('/time/rates', [MemberRateController::class, 'index'])->middleware('permission:time.rates.view');
    Route::patch('/time/rates/{membership}', [MemberRateController::class, 'update'])->middleware('permission:time.rates.manage');
    Route::get('/time/capacity', [CapacityController::class, 'index'])->middleware('permission:workload.view');

    // Lat 4 (BI-104, DEC-045): real capacity — work schedules,
    // holidays, leave/make-up records. Recording own leave rides
    // time.view (every staff role); confirming, editing others,
    // holidays and schedules need leave.manage (Owner/Admin).
    // Scope (own vs whole team) is decided in the controllers.
    Route::get('/leave-records', [LeaveController::class, 'index'])->middleware('permission:time.view');
    Route::get('/leave-records/export', [LeaveController::class, 'export'])->middleware('permission:time.view');
    Route::post('/leave-records', [LeaveController::class, 'store'])->middleware('permission:time.view');
    Route::patch('/leave-records/{leaveRecord}', [LeaveController::class, 'update'])->middleware('permission:time.view');
    Route::post('/leave-records/{leaveRecord}/confirm', [LeaveController::class, 'confirm'])->middleware('permission:leave.manage');
    Route::post('/leave-records/{leaveRecord}/reject', [LeaveController::class, 'reject'])->middleware('permission:leave.manage');
    Route::post('/leave-records/{leaveRecord}/cancel', [LeaveController::class, 'cancel'])->middleware('permission:time.view');
    Route::get('/holidays', [LeaveController::class, 'holidays'])->middleware('permission:time.view');
    Route::post('/holidays', [LeaveController::class, 'storeHoliday'])->middleware('permission:leave.manage');
    Route::patch('/holidays/{holiday}', [LeaveController::class, 'updateHoliday'])->middleware('permission:leave.manage');
    Route::post('/holidays/{holiday}/cancel', [LeaveController::class, 'cancelHoliday'])->middleware('permission:leave.manage');
    Route::post('/holidays/{holiday}/reactivate', [LeaveController::class, 'reactivateHoliday'])->middleware('permission:leave.manage');
    Route::get('/work-schedules', [WorkScheduleController::class, 'index'])->middleware('permission:time.view');
    Route::put('/work-schedules/agency', [WorkScheduleController::class, 'updateAgency'])->middleware('permission:leave.manage');
    Route::delete('/work-schedules/agency', [WorkScheduleController::class, 'destroyAgency'])->middleware('permission:leave.manage');
    Route::put('/work-schedules/members/{membership}', [WorkScheduleController::class, 'updateMember'])->middleware('permission:leave.manage');
    Route::delete('/work-schedules/members/{membership}', [WorkScheduleController::class, 'destroyMember'])->middleware('permission:leave.manage');

    // RC-5a (BE-032): backfill missing cost snapshots — Owner-only
    // via time.backfill, held by no non-Owner role this round.
    Route::get('/time/backfill/missing', [TimeCostBackfillController::class, 'missing'])->middleware('permission:time.backfill');
    Route::post('/time/backfill/preview', [TimeCostBackfillController::class, 'preview'])->middleware('permission:time.backfill');
    Route::post('/time/backfill', [TimeCostBackfillController::class, 'execute'])->middleware('permission:time.backfill');

    // RC-3 (BE-030): project expenses (pass-through + internal) and
    // profitability. The profitability route carries projects.view;
    // the controller gates the money block behind
    // projects.profitability.view (Owner-only) and gives PMs the
    // hours/estimate part only.
    Route::get('/projects/{project}/expenses', [ProjectExpenseController::class, 'index'])->middleware('permission:expenses.view');
    Route::post('/projects/{project}/expenses', [ProjectExpenseController::class, 'store'])->middleware('permission:expenses.manage');
    Route::patch('/projects/{project}/expenses/{expenseId}', [ProjectExpenseController::class, 'update'])->middleware('permission:expenses.manage');
    Route::delete('/projects/{project}/expenses/{expenseId}', [ProjectExpenseController::class, 'destroy'])->middleware('permission:expenses.manage');
    Route::get('/projects/{project}/expenses/{expenseId}/receipt', [ProjectExpenseController::class, 'downloadReceipt'])->middleware('permission:expenses.view');
    Route::get('/projects/{project}/profitability', [ProjectProfitabilityController::class, 'show'])->middleware('permission:projects.view');

    // RC-4 (BE-031): time-to-billing — preview unbilled billable
    // time + pass-through expenses and generate a draft invoice.
    // Reuses the Finance invoices.create permission (DEC-041).
    Route::get('/projects/{project}/unbilled', [TimeToBillingController::class, 'preview'])->middleware('permission:invoices.create');
    Route::post('/projects/{project}/unbilled/invoice', [TimeToBillingController::class, 'store'])->middleware('permission:invoices.create');
});

// Finance & Billing module (docs/FINANCE_CONTRACT.md, DEC-019) — same
// tenancy and permission model. The agency payment-details endpoint
// lives here too: it edits the caller's own agency only.
Route::prefix('v1')->middleware(['auth:sanctum', 'ability:app', 'tenant'])->group(function () {
    Route::get('/invoices', [InvoiceController::class, 'index'])->middleware('permission:invoices.view');
    Route::post('/invoices', [InvoiceController::class, 'store'])->middleware('permission:invoices.create');
    Route::get('/invoices/{invoice}', [InvoiceController::class, 'show'])->middleware('permission:invoices.view');
    Route::patch('/invoices/{invoice}', [InvoiceController::class, 'update'])->middleware('permission:invoices.update');
    Route::delete('/invoices/{invoice}', [InvoiceController::class, 'destroy'])->middleware('permission:invoices.delete');
    Route::post('/invoices/{invoice}/send', [InvoiceController::class, 'send'])->middleware('permission:invoices.send');
    Route::post('/invoices/{invoice}/cancel', [InvoiceController::class, 'cancel'])->middleware('permission:invoices.cancel');
    Route::get('/invoices/{invoice}/pdf', [InvoiceController::class, 'pdf'])->middleware('permission:invoices.pdf');

    Route::get('/invoices/{invoice}/payments', [PaymentController::class, 'index'])->middleware('permission:invoices.view');
    Route::post('/invoices/{invoice}/payments', [PaymentController::class, 'store'])->middleware('permission:payments.manage');
    Route::delete('/payments/{payment}', [PaymentController::class, 'destroy'])->middleware('permission:payments.manage');

    Route::get('/agencies/{agency}/payment-details', [AgencyPaymentDetailsController::class, 'show'])->middleware('permission:agencies.payment-details.update');
    Route::patch('/agencies/{agency}/payment-details', [AgencyPaymentDetailsController::class, 'update'])->middleware('permission:agencies.payment-details.update');
});

// Workspace Settings (docs/WORKSPACE_SETTINGS_CONTRACT.md, DEC-034) —
// the caller's own agency only, addressed as "current": the agency
// comes from the token's tenant context, never from the client.
// Reads are open to any active staff membership; writes and the QR
// upload/delete carry the settings permission (Owner + Admin, D1).
Route::prefix('v1')->middleware(['auth:sanctum', 'ability:app', 'tenant'])->group(function () {
    Route::get('/agencies/current/settings', [WorkspaceSettingsController::class, 'show']);
    Route::patch('/agencies/current/settings', [WorkspaceSettingsController::class, 'update'])->middleware('permission:agencies.settings.manage');
    Route::get('/agencies/current/payment-qr', [WorkspaceSettingsController::class, 'showQr']);
    Route::post('/agencies/current/payment-qr', [WorkspaceSettingsController::class, 'uploadQr'])->middleware('permission:agencies.settings.manage');
    Route::delete('/agencies/current/payment-qr', [WorkspaceSettingsController::class, 'destroyQr'])->middleware('permission:agencies.settings.manage');
    // Portal branding logo (BE-021, DEC-039) — same pattern as the
    // payment QR: read open to staff, writes carry the permission.
    Route::get('/agencies/current/logo', [WorkspaceSettingsController::class, 'showLogo']);
    Route::post('/agencies/current/logo', [WorkspaceSettingsController::class, 'uploadLogo'])->middleware('permission:agencies.settings.manage');
    Route::delete('/agencies/current/logo', [WorkspaceSettingsController::class, 'destroyLogo'])->middleware('permission:agencies.settings.manage');
});

// Workflow & Notifications (docs/WORKFLOW_CONTRACT.md, DEC-026) —
// system-generated, read/mark-read only; every query is pinned to
// the token identity in the token's agency, so no permission key.
Route::prefix('v1')->middleware(['auth:sanctum', 'ability:app', 'tenant'])->group(function () {
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::post('/notifications/{id}/read', [NotificationController::class, 'markRead']);
});

// Analytics & Reporting (docs/ANALYTICS_CONTRACT.md, DEC-029) —
// read-only aggregates computed at read time. The overview has no
// route permission: its sections are gated per membership permission
// inside the controller and it never 403s a staff member; the report
// endpoints carry their section permission (contract section 4).
Route::prefix('v1')->middleware(['auth:sanctum', 'ability:app', 'tenant'])->group(function () {
    Route::get('/analytics/overview', [AnalyticsController::class, 'overview']);
    Route::get('/reports/revenue', [ReportController::class, 'revenue'])->middleware('permission:invoices.view');
    Route::get('/reports/revenue/export', [ReportController::class, 'revenueExport'])->middleware('permission:invoices.view');
    Route::get('/reports/projects', [ReportController::class, 'projects'])->middleware('permission:projects.view');
    Route::get('/reports/clients', [ReportController::class, 'clients'])->middleware('permission:clients.view');

    // BI-1 Profitability & Cash Flow (BE-040, DEC-044; docs/BI_CONTRACT.md).
    // Profit money stays Owner-only via projects.profitability.view
    // (held by no non-Owner role); cash-flow/aging reuse invoices.view.
    // CSV and drill-down carry the same permission as their screen.
    Route::get('/bi/profitability/projects', [BiController::class, 'projects'])->middleware('permission:projects.profitability.view');
    Route::get('/bi/profitability/projects/export', [BiController::class, 'projectsExport'])->middleware('permission:projects.profitability.view');
    Route::get('/bi/profitability/clients', [BiController::class, 'clients'])->middleware('permission:projects.profitability.view');
    Route::get('/bi/profitability/clients/export', [BiController::class, 'clientsExport'])->middleware('permission:projects.profitability.view');
    Route::get('/bi/data-quality', [BiController::class, 'dataQuality'])->middleware('permission:projects.profitability.view');
    Route::get('/bi/drill-down/time-entries', [BiController::class, 'drillTimeEntries'])->middleware('permission:projects.profitability.view');
    Route::get('/bi/drill-down/expenses', [BiController::class, 'drillExpenses'])->middleware('permission:projects.profitability.view');
    // Lat 3 (BI-103, DEC-045): agency operating costs + operating
    // profit. Owner-only money via operating_costs.* (held by no
    // non-Owner role); ledger, templates, BI summary, drill-down
    // and CSV share the same gate.
    Route::get('/operating-costs', [OperatingCostController::class, 'index'])->middleware('permission:operating_costs.view');
    Route::get('/operating-costs/export', [OperatingCostController::class, 'export'])->middleware('permission:operating_costs.view');
    Route::post('/operating-costs', [OperatingCostController::class, 'store'])->middleware('permission:operating_costs.manage');
    Route::patch('/operating-costs/{operatingCost}', [OperatingCostController::class, 'update'])->middleware('permission:operating_costs.manage');
    Route::post('/operating-costs/{operatingCost}/cancel', [OperatingCostController::class, 'cancel'])->middleware('permission:operating_costs.manage');
    Route::post('/operating-costs/{operatingCost}/reactivate', [OperatingCostController::class, 'reactivate'])->middleware('permission:operating_costs.manage');
    Route::get('/operating-cost-templates', [OperatingCostController::class, 'templates'])->middleware('permission:operating_costs.view');
    Route::post('/operating-cost-templates', [OperatingCostController::class, 'storeTemplate'])->middleware('permission:operating_costs.manage');
    Route::patch('/operating-cost-templates/{template}', [OperatingCostController::class, 'updateTemplate'])->middleware('permission:operating_costs.manage');
    Route::post('/operating-cost-templates/{template}/generate', [OperatingCostController::class, 'generate'])->middleware('permission:operating_costs.manage');
    Route::get('/bi/operating-profit', [BiController::class, 'operatingProfit'])->middleware('permission:operating_costs.view');
    Route::get('/bi/operating-profit/export', [BiController::class, 'operatingProfitExport'])->middleware('permission:operating_costs.view');
    Route::get('/bi/drill-down/operating-costs', [BiController::class, 'drillOperatingCosts'])->middleware('permission:operating_costs.view');
    Route::get('/bi/cash-flow', [BiController::class, 'cashFlow'])->middleware('permission:invoices.view');
    Route::get('/bi/cash-flow/export', [BiController::class, 'cashFlowExport'])->middleware('permission:invoices.view');
    Route::get('/bi/receivables/aging', [BiController::class, 'aging'])->middleware('permission:invoices.view');
    Route::get('/bi/receivables/aging/export', [BiController::class, 'agingExport'])->middleware('permission:invoices.view');
    Route::get('/bi/drill-down/invoices', [BiController::class, 'drillInvoices'])->middleware('permission:invoices.view');
    Route::get('/bi/drill-down/payments', [BiController::class, 'drillPayments'])->middleware('permission:invoices.view');

    // BI-2 Productivity & Capacity (BE-041, DEC-044; BI_CONTRACT
    // section 6). workload.view gates the surface (Sales/Accountant
    // blocked); scope + Owner-only unbilled money enforced inside.
    Route::get('/bi/productivity/people', [BiProductivityController::class, 'people'])->middleware('permission:workload.view');
    Route::get('/bi/productivity/people/export', [BiProductivityController::class, 'peopleExport'])->middleware('permission:workload.view');
    Route::get('/bi/productivity/teams', [BiProductivityController::class, 'teams'])->middleware('permission:workload.view');
    Route::get('/bi/productivity/teams/export', [BiProductivityController::class, 'teamsExport'])->middleware('permission:workload.view');
    Route::get('/bi/productivity/trend', [BiProductivityController::class, 'trend'])->middleware('permission:workload.view');
    Route::get('/bi/productivity/trend/export', [BiProductivityController::class, 'trendExport'])->middleware('permission:workload.view');
    Route::get('/bi/productivity/unbilled', [BiProductivityController::class, 'unbilled'])->middleware('permission:workload.view');
    Route::get('/bi/productivity/unbilled/export', [BiProductivityController::class, 'unbilledExport'])->middleware('permission:workload.view');
    Route::get('/bi/productivity/drill-down/time-entries', [BiProductivityController::class, 'drillTimeEntries'])->middleware('permission:workload.view');
    Route::get('/bi/productivity/drill-down/committed-tasks', [BiProductivityController::class, 'drillCommittedTasks'])->middleware('permission:workload.view');
    // Lat 4 (BI-104): holiday/leave/make-up records behind a
    // member's real capacity, same scope as the people table.
    Route::get('/bi/productivity/drill-down/capacity', [BiProductivityController::class, 'drillCapacity'])->middleware('permission:workload.view');

    // BI-3 Approval Operations (BE-042, DEC-044; BI_CONTRACT
    // section 7). No single route permission expresses the gate:
    // portal.approvals.manage sees the whole agency, a Team Member
    // only visible projects, Sales/Accountant are blocked inside
    // the controller even with invoices.view. Money behind the
    // download lock follows invoices.view independently.
    Route::get('/bi/approvals/summary', [BiApprovalController::class, 'summary']);
    Route::get('/bi/approvals/clients', [BiApprovalController::class, 'clients']);
    Route::get('/bi/approvals/clients/export', [BiApprovalController::class, 'clientsExport']);
    Route::get('/bi/approvals/projects', [BiApprovalController::class, 'projects']);
    Route::get('/bi/approvals/projects/export', [BiApprovalController::class, 'projectsExport']);
    Route::get('/bi/approvals/trend', [BiApprovalController::class, 'trend']);
    Route::get('/bi/approvals/trend/export', [BiApprovalController::class, 'trendExport']);
    Route::get('/bi/approvals/pending', [BiApprovalController::class, 'pending']);
    Route::get('/bi/approvals/pending/export', [BiApprovalController::class, 'pendingExport']);
    Route::get('/bi/approvals/locked-files', [BiApprovalController::class, 'lockedFiles']);
    Route::get('/bi/approvals/locked-files/export', [BiApprovalController::class, 'lockedFilesExport']);
    Route::get('/bi/approvals/drill-down/approvals', [BiApprovalController::class, 'drillApprovals']);
});

// Portal project view (docs/PROJECT_CONTRACT.md endpoints 17-18) —
// read-only, scoped to the signed-in client's own projects.
Route::prefix('v1/portal')->middleware(['auth:sanctum', 'ability:portal', 'tenant'])->group(function () {
    Route::get('/projects', [PortalProjectController::class, 'index']);
    Route::get('/projects/{projectId}', [PortalProjectController::class, 'show']);

    // Portal invoices (docs/FINANCE_CONTRACT.md section 4.6) —
    // read-only, scoped to the signed-in client's own invoices.
    Route::get('/invoices', [PortalInvoiceController::class, 'index']);
    Route::get('/invoices/{invoiceId}', [PortalInvoiceController::class, 'show']);
    // Slice 3 (DEC-036): PDF download of the client's own issued
    // invoices, rendered by the shared builder the staff side uses.
    Route::get('/invoices/{invoiceId}/pdf', [PortalInvoiceController::class, 'pdf']);

    // The agency's payment QR image (DEC-034 D5) — pinned to the
    // agency of the caller's client membership; 404 when absent.
    Route::get('/payment-qr', [PortalPaymentQrController::class, 'show']);

    // The agency's branding logo (BE-021, DEC-039) — same pinning
    // and 404 semantics as the payment QR above.
    Route::get('/agency-logo', [PortalAgencyLogoController::class, 'show']);

    // FE-059: agency member avatar stream for Portal surfaces
    // (same-agency pinned in the controller).
    Route::get('/users/{userId}/avatar', [PortalAuthController::class, 'showMemberAvatar']);

    // Group 7 — Client Portal & Collaboration (docs/
    // PORTAL_CONTRACT.md section 3.1, DEC-028): dashboard aggregate,
    // two-way file sharing, the per-project discussion thread,
    // approval responses and the composed communication history.
    // Everything stays pinned to the membership's client record.
    Route::get('/dashboard', [PortalDashboardController::class, 'show']);

    Route::get('/projects/{projectId}/files', [PortalProjectFileController::class, 'index']);
    Route::post('/projects/{projectId}/files', [PortalProjectFileController::class, 'store']);
    Route::get('/projects/{projectId}/files/{fileId}/download', [PortalProjectFileController::class, 'download']);
    Route::get('/projects/{projectId}/files/{fileId}/versions', [PortalProjectFileController::class, 'versions']);
    Route::post('/projects/{projectId}/files/{fileId}/versions', [PortalProjectFileController::class, 'storeVersion']);
    Route::delete('/projects/{projectId}/files/{fileId}', [PortalProjectFileController::class, 'destroy']);

    Route::get('/projects/{projectId}/comments', [PortalCommentController::class, 'index']);
    Route::post('/projects/{projectId}/comments', [PortalCommentController::class, 'store']);
    Route::get('/projects/{projectId}/files/{fileId}/comments', [PortalCommentController::class, 'indexForFile']);
    Route::post('/projects/{projectId}/files/{fileId}/comments', [PortalCommentController::class, 'storeForFile']);
    Route::patch('/projects/{projectId}/files/{fileId}/comments/{commentId}', [PortalCommentController::class, 'updateForFile']);
    Route::delete('/projects/{projectId}/files/{fileId}/comments/{commentId}', [PortalCommentController::class, 'destroyForFile']);

    Route::get('/projects/{projectId}/approvals', [PortalApprovalController::class, 'index']);
    // FIX-096: batch list for the Portal batch filter, scoped to
    // the membership's client record like every Portal project.
    Route::get('/projects/{projectId}/delivery-batches', [PortalApprovalController::class, 'batches']);
    Route::post('/projects/{projectId}/approvals/{approvalId}/respond', [PortalApprovalController::class, 'respond']);
    Route::get('/projects/{projectId}/approvals/{approvalId}/record.pdf', [PortalApprovalController::class, 'record']);

    // Khoi B (FIX-097): scope changes sent to the client —
    // confirm/reject with the atomic first-response claim.
    Route::get('/projects/{projectId}/scope-changes', [PortalScopeChangeController::class, 'index']);
    Route::post('/projects/{projectId}/scope-changes/{scopeChangeId}/respond', [PortalScopeChangeController::class, 'respond']);

    Route::get('/projects/{projectId}/history', [PortalHistoryController::class, 'show']);
});
