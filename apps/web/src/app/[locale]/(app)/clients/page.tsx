"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { HelpHint } from "@/components/ui/HelpHint";
import { Select } from "@/components/ui/Select";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { DataTable, DataTableSkeleton } from "@/components/ui/DataTable";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton, SkeletonCardGrid, useColdSkeleton } from "@/components/ui/Skeleton";
import { Forbidden, isForbiddenError } from "@/components/ui/Forbidden";
import {
  createClient,
  createTag,
  deleteClient,
  listClientsPage,
  listDirectoryUsers,
  listTags,
} from "@/lib/clients/api";
import { statusBadgeClass } from "@/lib/status-colors";
import type {
  Client,
  ClientStatus,
  DirectoryUser,
  Tag,
} from "@/lib/clients/types";

const CLIENT_STATUSES: ClientStatus[] = ["active", "paused", "churned"];

const inputCls =
  "w-full rounded-md border border-border bg-white px-3 py-2 text-sm";
const labelCls = "mb-1 block text-sm font-medium";

export default function ClientsPage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const t = useTranslations("Clients");
  const confirmAction = useConfirm();
  const c = useTranslations("Common");

  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [tagError, setTagError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [tags, setTags] = useState<Tag[]>([]);
  const [users, setUsers] = useState<DirectoryUser[]>([]);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tagId, setTagId] = useState("");
  const [managerId, setManagerId] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [total, setTotal] = useState(0);
  const [lastPage, setLastPage] = useState(1);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({
    name: "",
    type: "company",
    status: "active",
    email: "",
    phone: "",
    website: "",
    address: "",
    tax_code: "",
    account_manager_id: "",
    org_legal_name: "",
    org_industry: "",
    org_size: "",
    org_address: "",
    org_tax_code: "",
    org_website: "",
  });
  const [formTags, setFormTags] = useState<number[]>([]);

  const [newTagName, setNewTagName] = useState("");
  const [creatingTag, setCreatingTag] = useState(false);

  useEffect(() => {
    if (!isLoading && !session) router.replace("/login");
  }, [isLoading, session, router]);

  useEffect(() => {
    listTags()
      .then(setTags)
      .catch(() => setTags([]));
    listDirectoryUsers()
      .then(setUsers)
      .catch(() => setUsers([]));
  }, []);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listClientsPage({
        q: q || undefined,
        status: status || undefined,
        tag_id: tagId ? Number(tagId) : undefined,
        account_manager_id: managerId ? Number(managerId) : undefined,
        page,
        per_page: perPage,
      });
      setClients(res.data || []);
      setTotal(res.meta?.total ?? res.data?.length ?? 0);
      setLastPage(res.meta?.last_page ?? 1);
      setHasLoaded(true);
      setForbidden(false);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(e instanceof Error ? e.message : t("errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, q, status, tagId, managerId, page, perPage]);

  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  const showSkeleton = useColdSkeleton(loading && !hasLoaded);
  const refetching = loading && hasLoaded;

  const canCreate = !!session?.user.permissions.includes("clients.create");
  const canDelete = !!session?.user.permissions.includes("clients.delete");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFormError(null);
    try {
      const payload: Record<string, unknown> = {
        name: form.name,
        type: form.type,
        status: form.status,
        email: form.email || null,
        phone: form.phone || null,
        website: form.website || null,
        address: form.address || null,
        tax_code: form.tax_code || null,
        account_manager_id: form.account_manager_id
          ? Number(form.account_manager_id)
          : null,
        tag_ids: formTags,
      };
      if (form.type === "company") {
        payload.organization = {
          legal_name: form.org_legal_name || null,
          industry: form.org_industry || null,
          size: form.org_size || null,
          address: form.org_address || null,
          tax_code: form.org_tax_code || null,
          website: form.org_website || null,
        };
      }
      await createClient(payload);
      setShowCreate(false);
      setFormTags([]);
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : t("errors.createFailed"));
    } finally {
      setCreating(false);
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    setCreatingTag(true);
    setTagError(null);
    try {
      const tag = await createTag({ name: newTagName.trim() });
      setTags((prev) => [...prev, tag]);
      setNewTagName("");
    } catch (e) {
      setTagError(e instanceof Error ? e.message : t("errors.saveFailed"));
    } finally {
      setCreatingTag(false);
    }
  };

  const handleDelete = async (client: Client) => {
    if (!(await confirmAction(t("confirmDelete"), { intent: "delete" }))) return;
    try {
      await deleteClient(client.id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errors.deleteFailed"));
    }
  };

  const toggleFormTag = (id: number) =>
    setFormTags((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  if (forbidden) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Forbidden />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
            <HelpHint topic="clientManagement" />
          </div>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {isLoading ? (
          // FIX-096: permission-dependent button keeps its slot.
          <Skeleton className="h-10 w-40 rounded-md" />
        ) : canCreate && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            <Icon name="building-2" className="h-4 w-4" />
            {t("newClient")}
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          placeholder={t("filters.search")}
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          className="min-w-[180px] flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm"
        />
        <Select
          value={status}
          onValueChange={(v) => { setStatus(v); setPage(1); }}
          options={[
            { value: "", label: `${t("filters.all")} ${t("filters.status")}` },
            ...CLIENT_STATUSES.map((s) => ({ value: s, label: t(`statuses.${s}`) })),
          ]}
          className="w-[190px] max-w-full"
        />
        <Select
          value={tagId}
          onValueChange={(v) => { setTagId(v); setPage(1); }}
          options={[
            { value: "", label: `${t("filters.all")} ${t("filters.tag")}` },
            ...tags.map((tag) => ({ value: String(tag.id), label: tag.name })),
          ]}
          className="w-[190px] max-w-full"
        />
        <Select
          value={managerId}
          onValueChange={(v) => { setManagerId(v); setPage(1); }}
          options={[
            { value: "", label: `${t("filters.all")} ${t("filters.manager")}` },
            ...users.map((u) => ({ value: String(u.id), label: u.name })),
          ]}
          className="w-[190px] max-w-full"
        />
      </div>

      {canCreate && (
        <form onSubmit={handleCreateTag} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1 sm:max-w-xs">
            <label className={labelCls}>{t("tags.name")}</label>
            <input
              placeholder={t("placeholders.tagName")}
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              className={inputCls}
            />
          </div>
          <button
            type="submit"
            disabled={creatingTag}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
          ><Icon name="plus" className="h-3.5 w-3.5" /> 
            {t("newTag")}
          </button>
        </form>
      )}
      {tagError && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {tagError}
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showCreate && canCreate && (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-card bg-card shadow-soft p-5"
        >
          {formError && (
            <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {formError}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>{t("fields.name")} *</label>
              <input
                required
                placeholder={t("placeholders.name")}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t("fields.type")}</label>
              <Select
                value={form.type}
                onValueChange={(v) => setForm({ ...form, type: v })}
                options={[
                  { value: "company", label: t("types.company") },
                  { value: "individual", label: t("types.individual") },
                ]}
                className="w-full"
              />
            </div>
            <div>
              <label className={labelCls}>{t("fields.status")}</label>
              <Select
                value={form.status}
                onValueChange={(v) => setForm({ ...form, status: v })}
                options={CLIENT_STATUSES.map((s) => ({ value: s, label: t(`statuses.${s}`) }))}
                className="w-full"
              />
            </div>
            <div>
              <label className={labelCls}>{t("fields.manager")}</label>
              <Select
                value={form.account_manager_id}
                onValueChange={(v) => setForm({ ...form, account_manager_id: v })}
                options={[
                  { value: "", label: "—" },
                  ...users.map((u) => ({ value: String(u.id), label: u.name })),
                ]}
                className="w-full"
              />
            </div>
            <div>
              <label className={labelCls}>{t("fields.email")}</label>
              <input
                type="email"
                placeholder={t("placeholders.email")}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t("fields.phone")}</label>
              <input
                placeholder={t("placeholders.phone")}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t("fields.website")}</label>
              <input
                placeholder={t("placeholders.website")}
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>{t("fields.taxCode")}</label>
              <input
                placeholder={t("placeholders.taxCode")}
                value={form.tax_code}
                onChange={(e) => setForm({ ...form, tax_code: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>{t("fields.address")}</label>
              <input
                placeholder={t("placeholders.address")}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          {form.type === "company" && (
            <fieldset className="space-y-3 rounded-xl bg-slate-50/60 p-4">
              <legend className="px-1 text-sm font-medium">
                {t("fields.organization")}
              </legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>{t("fields.legalName")}</label>
                  <input
                    placeholder={t("placeholders.legalName")}
                    value={form.org_legal_name}
                    onChange={(e) =>
                      setForm({ ...form, org_legal_name: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>{t("fields.industry")}</label>
                  <input
                    placeholder={t("placeholders.industry")}
                    value={form.org_industry}
                    onChange={(e) =>
                      setForm({ ...form, org_industry: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>{t("fields.size")}</label>
                  <input
                    placeholder={t("placeholders.size")}
                    value={form.org_size}
                    onChange={(e) =>
                      setForm({ ...form, org_size: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>{t("fields.taxCode")}</label>
                  <input
                    placeholder={t("placeholders.taxCode")}
                    value={form.org_tax_code}
                    onChange={(e) =>
                      setForm({ ...form, org_tax_code: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>{t("fields.website")}</label>
                  <input
                    placeholder={t("placeholders.website")}
                    value={form.org_website}
                    onChange={(e) =>
                      setForm({ ...form, org_website: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>{t("fields.address")}</label>
                  <input
                    placeholder={t("placeholders.address")}
                    value={form.org_address}
                    onChange={(e) =>
                      setForm({ ...form, org_address: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            </fieldset>
          )}

          {tags.length > 0 && (
            <div>
              <span className={labelCls}>{t("fields.tags")}</span>
              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <label
                    key={tag.id}
                    className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-border px-3 py-1 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={formTags.includes(tag.id)}
                      onChange={() => toggleFormTag(tag.id)}
                    />
                    {tag.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            ><Icon name="plus" className="h-4 w-4" /> 
              {t("actions.create")}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-accent"
            >
              {t("actions.cancel")}
            </button>
          </div>
        </form>
      )}

      {/* Content */}
      <div className="min-h-[320px]">
        {loading && !hasLoaded ? (
          showSkeleton ? (
            <>
              <div className="hidden lg:block">
                <DataTableSkeleton columns={["w-[26%]", "w-[11%]", "w-[15%]", "w-[19%]", "w-[13%]", "w-[9%]", "w-[7%]"]} />
              </div>
              <div className="lg:hidden">
                <SkeletonCardGrid variant="xl3" />
              </div>
            </>
          ) : (
            <div className="min-h-[240px]" />
          )
        ) : clients.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 p-8 text-center">
            <Icon name="building-2" className="mb-3 h-8 w-8 text-muted-foreground" />
            <h3 className="text-base font-semibold text-foreground">
              {t("empty.title")}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {t("empty.description")}
            </p>
          </div>
        ) : (
          <div aria-busy={refetching} className={refetching ? "pointer-events-none opacity-60 transition-opacity" : undefined}>
            <div className="hidden lg:block">
              <DataTable
                columns={[
                  {
                    key: "name",
                    header: t("fields.name"),
                    width: "w-[26%]",
                    render: (client) => (
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium text-foreground">{client.name}</span>
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-accent px-2 py-0.5 text-xs text-muted-foreground">
                          {t(`types.${client.type}`)}
                        </span>
                      </span>
                    ),
                  },
                  {
                    key: "status",
                    header: t("fields.status"),
                    width: "w-[11%]",
                    render: (client) => (
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(client.status)}`}>
                        {t(`statuses.${client.status}`)}
                      </span>
                    ),
                  },
                  {
                    key: "manager",
                    header: t("fields.manager"),
                    width: "w-[15%]",
                    render: (client) => <span className="block truncate">{client.account_manager?.name ?? "—"}</span>,
                  },
                  {
                    key: "email",
                    header: t("fields.email"),
                    width: "w-[19%]",
                    render: (client) => <span className="block truncate">{client.email ?? "—"}</span>,
                  },
                  {
                    key: "phone",
                    header: t("fields.phone"),
                    width: "w-[13%]",
                    render: (client) => <span className="block truncate">{client.phone ?? "—"}</span>,
                  },
                  {
                    key: "portalAccounts",
                    header: t("fields.portalAccounts"),
                    width: "w-[9%]",
                    cellClassName: "tabular-nums",
                    render: (client) => client.portal_accounts_count ?? 0,
                  },
                  {
                    key: "actions",
                    header: "",
                    width: "w-[7%]",
                    render: (client) =>
                      canDelete ? (
                        <ActionMenu
                          items={[
                            {
                              label: t("actions.delete"),
                              icon: "trash-2",
                              danger: true,
                              onClick: () => handleDelete(client),
                            },
                          ]}
                        />
                      ) : null,
                  },
                ]}
                rows={clients}
                rowKey={(client) => client.id}
                onRowClick={(client) => router.push(`/clients/${client.id}`)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 lg:hidden">
            {clients.map((client) => (
              <div
                key={client.id}
                onClick={() => router.push(`/clients/${client.id}`)}
                className="flex cursor-pointer flex-col gap-3 rounded-card bg-card p-5 shadow-soft transition-shadow hover:shadow-soft-lg"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-foreground">{client.name}</span>
                  <div className="flex shrink-0 items-start gap-1">
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(client.status)}`}>
                      {t(`statuses.${client.status}`)}
                    </span>
                    {canDelete && (
                      <ActionMenu
                        items={[
                          {
                            label: t("actions.delete"),
                            icon: "trash-2",
                            danger: true,
                            onClick: () => handleDelete(client),
                          },
                        ]}
                      />
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <span className="whitespace-nowrap rounded-full bg-accent px-2 py-0.5">
                    {t(`types.${client.type}`)}
                  </span>
                  {(client.tags || []).map((tag) => (
                    <span
                      key={tag.id}
                      className="whitespace-nowrap rounded-full bg-accent px-2 py-0.5"
                    >
                      {tag.name}
                    </span>
                  ))}
                </div>
                <dl className="space-y-1 text-sm text-muted-foreground">
                  {client.account_manager && (
                    <div className="flex gap-2">
                      <dt className="font-medium text-foreground">
                        {t("fields.manager")}:
                      </dt>
                      <dd className="truncate">{client.account_manager.name}</dd>
                    </div>
                  )}
                  {client.email && (
                    <div className="flex gap-2">
                      <dt className="font-medium text-foreground">
                        {t("fields.email")}:
                      </dt>
                      <dd className="truncate">{client.email}</dd>
                    </div>
                  )}
                  {client.phone && (
                    <div className="flex gap-2">
                      <dt className="font-medium text-foreground">
                        {t("fields.phone")}:
                      </dt>
                      <dd className="truncate">{client.phone}</dd>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <dt className="font-medium text-foreground">
                      {t("fields.portalAccounts")}:
                    </dt>
                    <dd>{client.portal_accounts_count ?? 0}</dd>
                  </div>
                </dl>
              </div>
              ))}
            </div>
            {total > 0 && (
              <div className="mt-6">
                <Pagination
                  page={page}
                  perPage={perPage}
                  total={total}
                  lastPage={lastPage}
                  onPageChange={setPage}
                  onPerPageChange={(value) => {
                    setPerPage(value);
                    setPage(1);
                  }}
                  disabled={loading}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
