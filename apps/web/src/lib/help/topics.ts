/**
 * FE-062 help-hint topics. Each key must exist under Help.topics in both
 * message files with a title and 3–5 steps (guarded by topics.test.ts
 * against the real message JSON).
 */
export const HELP_TOPICS = [
  "downloadLock",
  "fileVersions",
  "approvalDeadline",
  "fileComments",
  "backfillRates",
  "capacity",
  // Lat 4 (BI-104): schedules, holidays, leave confirmation.
  "leaveSchedule",
  "collaborators",
  "acceptanceRecord",
  // FE-063 (PO 2026-12-16): statistics-card explanations + main
  // feature-operation guides, each naming where its data comes from.
  "budgetReconciliation",
  "profitabilityMetrics",
  "passThroughCosts",
  "projectHoursMetrics",
  "dashboardMetrics",
  "reportsMetrics",
  "workloadMetrics",
  "timeEntry",
  "memberRates",
  "projectExpenses",
  "unbilledBilling",
  "invoiceFlow",
  "leadPipeline",
  "projectSetup",
  "clientManagement",
  "teamInvitations",
  "agencySettings",
  "portalInvoices",
  // FE-065 (BI-1b): Business Insights metric guides with formulas.
  "biProfitability",
  // Lat 3 (BI-103): operating-profit layer + recurring templates.
  "biOperatingProfit",
  "biCashFlow",
  "biAging",
  "biDataQuality",
  // FE-066 (BI-2b): productivity guides with formulas.
  "biCapacityVsBillable",
  "biCommittedWeek",
  "biUnbilledHours",
  // FE-068 (BI-3b): approval-operations guides with formulas.
  "biApprovalResponse",
  "biApprovalRepeat",
  "biApprovalWait",
  "biApprovalLock",
] as const;

export type HelpTopic = (typeof HELP_TOPICS)[number];
