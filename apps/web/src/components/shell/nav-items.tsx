"use client";

import { useTranslations } from "next-intl";

export type NavGroup = "overview" | "management" | "finance";

export type NavItem = {
  key: string;
  href: string;
  icon: string;
  /** Sidebar group label (DEC-038 §17); items render grouped in array order. */
  group: NavGroup;
  disabled?: boolean;
  /** Shown when the session holds any of these permissions (FE-065). */
  permissions?: string[];
};

/**
 * Navigation for the internal app shell (Classic Sidebar, DEC-013).
 * Only routes that actually exist are enabled; upcoming modules are shown
 * as disabled placeholders so the shell stays stable as features land.
 */
export function useNavItems(): NavItem[] {
  const t = useTranslations("Shell.nav");
  return [
    { key: "dashboard", href: "/dashboard", icon: "layout-dashboard", group: "overview", permissions: ["workspace.view"] },
    { key: "leads", href: "/leads", icon: "users", group: "management", permissions: ["leads.view"] },
    { key: "clients", href: "/clients", icon: "building-2", group: "management", permissions: ["clients.view"] },
    { key: "projects", href: "/projects", icon: "folder-kanban", group: "management", permissions: ["projects.view"] },
    { key: "team", href: "/team/teams", icon: "users", group: "management", permissions: ["teams.view"] },
    { key: "tasks", href: "/tasks", icon: "check-square", group: "management", disabled: true },
    { key: "time", href: "/time", icon: "clock", group: "management", permissions: ["time.view"] },
    { key: "invoices", href: "/invoices", icon: "receipt", group: "finance", permissions: ["invoices.view"] },
    // Lat 3 (BI-103): agency operating costs are Owner-only money;
    // the entry hides without operating_costs.view and the direct
    // link still answers the 403 page.
    { key: "operatingCosts", href: "/operating-costs", icon: "wallet", group: "finance", permissions: ["operating_costs.view"] },
    { key: "reports", href: "/reports", icon: "chart-bar", group: "finance", permissions: ["invoices.view", "projects.view", "clients.view"] },
    {
      key: "insights",
      href: "/insights",
      icon: "chart-bar",
      group: "finance",
      // BI-1/BI-2/BI-3 (DEC-044): profit Owner-only, cash flow
      // invoices.view, productivity workload.view, approval
      // operations portal.approvals.manage (Team Member reaches the
      // last two scoped); the entry appears when any surface is.
      permissions: [
        "projects.profitability.view",
        "invoices.view",
        "workload.view",
        "portal.approvals.manage",
      ],
    },
  ];
}