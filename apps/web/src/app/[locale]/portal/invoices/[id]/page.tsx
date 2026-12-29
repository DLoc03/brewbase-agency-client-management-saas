"use client";

import { useEffect, useState } from "react";
import { expireSessionIfUnauthorized } from "@/lib/auth/session-expired";
import { useParams } from "next/navigation";
import { Link } from "@/i18n/routing";
import { usePortalAuth } from "@/lib/portal-auth";
import { useTranslations, useLocale } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Skeleton } from "@/components/ui/Skeleton";
import { statusBadgeClass } from "@/lib/status-colors";
import { formatMoney } from "@/lib/currency";
import {
  downloadPortalInvoicePdf,
  isInvoiceDownloadable,
} from "@/lib/portal-invoices/pdf";

export default function PortalInvoiceDetailPage() {
  const params = useParams();
  const id = Number(params?.id);
  const { session, isLoading } = usePortalAuth();
  const locale = useLocale();
  const t = useTranslations("Portal.invoices");
  const tSettings = useTranslations("Settings");
  const c = useTranslations("Common");
  const currency = "USD";

  const [invoice, setInvoice] = useState<{
    id: number;
    number: string;
    project: { id: number; name: string } | null;
    status: string;
    issue_date: string;
    due_date: string | null;
    notes: string | null;
    total: string | number;
    balance_due: string | number;
    items: Array<{
      id: number;
      description: string;
      quantity: string | number;
      unit_price: string | number;
      amount: string | number;
    }>;
    payment_details: {
      bank_name: string | null;
      bank_account_number: string | null;
      bank_account_holder: string | null;
      vietqr_payload: string | null;
    } | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState(false);

  const fmtMoney = (value: string | number | null | undefined) =>
    formatMoney(value, currency, locale) || "0";

  const fmtDate = (value: string | null | undefined) => {
    if (!value) return "—";
    try {
      return new Date(value).toLocaleDateString(locale);
    } catch {
      return value;
    }
  };

  useEffect(() => {
    if (!session || !id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/portal/invoices/${id}`, {
          headers: { Accept: "application/json" },
        });
        expireSessionIfUnauthorized("portal", res.status, `/api/portal/invoices/${id}`);
        if (!res.ok) throw new Error("load failed");
        const body = await res.json();
        if (!cancelled) setInvoice(body.data || null);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, id]);

  const handleDownloadPdf = async () => {
    if (!invoice) return;
    setPdfError(false);
    setDownloading(true);
    try {
      await downloadPortalInvoicePdf(invoice.id, invoice.number);
    } catch {
      setPdfError(true);
    } finally {
      setDownloading(false);
    }
  };

  if (isLoading || loading) {
    // FIX-096 static frame: back link anchors the page; invoice
    // number/amounts are data, so the card stays skeleton.
    return (
      <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-4 pb-10 sm:px-6 lg:px-8" aria-busy="true">
        <Link
          href="/portal/invoices"
          className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-[var(--brand-ink)] hover:underline"
        >
          <Icon name="chevron-left" className="h-4 w-4" />
          {t("detail.back")}
        </Link>
        <div className="rounded-card bg-white p-4 shadow-soft sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between mb-4">
            <div>
              <Skeleton className="h-8 w-48 max-w-full" />
              <Skeleton className="mt-2 h-5 w-24 rounded-full" />
            </div>
            <div className="mt-4 sm:mt-0">
              <Skeleton className="h-7 w-32" />
              <Skeleton className="mt-1 h-4 w-40" />
            </div>
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-5/6" />
          <Skeleton className="mt-2 h-4 w-2/3" />
        </div>
      </main>
    );
  }

  if (error || !invoice) {
    return (
      <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-4 pb-10 sm:px-6 lg:px-8">
        <div className="rounded-card bg-red-50 p-4 shadow-soft sm:p-6 text-center">
          <h2 className="text-lg font-bold text-red-800">
            {t("notFound")}
          </h2>
          <p className="mt-2 text-sm text-red-700">{t("loadError")}</p>
        </div>
      </main>
    );
  }

  const subtotal = Number(invoice.total || 0) - Number(invoice.balance_due || 0);

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-4 pb-10 sm:px-6 lg:px-8">
      <Link
        href="/portal/invoices"
        className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-[var(--brand-ink)] hover:underline"
      >
        <Icon name="chevron-left" className="h-4 w-4" />
        {t("detail.back")}
      </Link>
      <div className="rounded-card bg-white p-4 shadow-soft sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {invoice.number}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 mt-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(invoice.status)}`}
            >
              {t(`statuses.${invoice.status}`)}
            </span>
          </div>
          <div className="text-right mt-4 sm:mt-0">
            <div className="text-lg font-semibold text-slate-900">
              {fmtMoney(invoice.total)}
            </div>
            <div className="text-xs text-slate-500">
              {t("fields.balanceDue")}: {fmtMoney(invoice.balance_due)}
            </div>
          </div>
        </div>

        {isInvoiceDownloadable(invoice.status) && (
          <div className="mb-4">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[var(--brand-tint)] px-4 py-2 text-sm font-semibold text-[var(--brand-ink)] transition-colors hover:bg-[var(--brand)] hover:text-[var(--brand-on)] disabled:opacity-50"
            >
              <Icon name="download" className="h-4 w-4" />
              {t("actions.downloadPdf")}
            </button>
            {pdfError && (
              <p role="alert" className="mt-2 text-sm font-medium text-red-600">
                {t("downloadError")}
              </p>
            )}
          </div>
        )}

        <dl className="grid gap-2 sm:grid-cols-3 text-sm">
          <div className="col-span-3 sm:col-span-1">
            <dt className="text-slate-500 text-xs">
              {t("fields.customer")}
            </dt>
            <dd className="text-slate-900">{session?.client.name ?? "—"}</dd>
          </div>
          {invoice.project && (
            <div className="col-span-3 sm:col-span-1">
              <dt className="text-slate-500 text-xs">
                {t("fields.project")}
              </dt>
              <dd className="text-slate-900">{invoice.project.name}</dd>
            </div>
          )}
          <div className="col-span-3 sm:col-span-1">
            <dt className="text-slate-500 text-xs">
              {t("fields.issueDate")}
            </dt>
            <dd className="text-slate-900">{fmtDate(invoice.issue_date)}</dd>
          </div>
          <div className="col-span-3 sm:col-span-1">
            <dt className="text-slate-500 text-xs">
              {t("fields.dueDate")}
            </dt>
            <dd className="text-slate-900">{fmtDate(invoice.due_date)}</dd>
          </div>
        </dl>

        {invoice.notes && (
          <div className="mt-6">
            <dt className="text-slate-500 text-xs mb-1">
              {t("fields.notes")}
            </dt>
            <dd className="text-slate-700">{invoice.notes}</dd>
          </div>
        )}

        {/* Line items */}
        <div className="mt-6">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">
            {t("detail.lineItems")}
          </h2>
          <table className="w-full text-sm divide-y divide-slate-200">
            <thead>
              <tr>
                <th className="p-3 text-left text-slate-500 text-xs font-medium">
                  {t("fields.description")}
                </th>
                <th className="p-3 text-right text-slate-500 text-xs font-medium w-[80px]">
                  {t("fields.quantity")}
                </th>
                <th className="p-3 text-right text-slate-500 text-xs font-medium w-[100px]">
                  {t("fields.amount")}
                </th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item) => (
                <tr key={item.id}>
                  <td className="p-3 text-slate-700">{item.description}</td>
                  <td className="p-3 text-right text-slate-700">
                    {Number(item.quantity || 0)}
                  </td>
                  <td className="p-3 text-right text-slate-700">
                    {fmtMoney(item.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Bank / VietQR details for the client to transfer */}
        {invoice.payment_details && (
          <div className="mt-6 rounded-card bg-[var(--brand-tint)] p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-slate-900 mb-4">
              {t("detail.bankDetails")}
            </h2>
            <dl className="space-y-2 text-sm">
              <div className="flex gap-2">
                <dt className="text-[var(--brand-ink)] text-xs w-[160px]">
                  {t("paymentDetails.bankName")}
                </dt>
                <dd className="text-slate-900">
                  {invoice.payment_details.bank_name || "—"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-[var(--brand-ink)] text-xs w-[160px]">
                  {t("paymentDetails.bankAccountNumber")}
                </dt>
                <dd className="text-slate-900 truncate">
                  {invoice.payment_details.bank_account_number || "—"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-[var(--brand-ink)] text-xs w-[160px]">
                  {t("paymentDetails.bankAccountHolder")}
                </dt>
                <dd className="text-slate-900">
                  {invoice.payment_details.bank_account_holder || "—"}
                </dd>
              </div>
              {invoice.payment_details.vietqr_payload && (
                <div className="flex gap-2">
                  <dt className="text-[var(--brand-ink)] text-xs w-[160px]">
                    {t("paymentDetails.vietqrPayload")}
                  </dt>
                  <dd className="text-slate-900 truncate text-xs">
                    {invoice.payment_details.vietqr_payload}
                  </dd>
                </div>
              )}
            </dl>
            <QrImage src="/api/portal/payment-qr" caption={tSettings("payment.qrCaption")} />
            <p className="mt-3 text-xs text-[var(--brand-ink)]">
              {t("portalPayHint")}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}


function QrImage({ src, caption }: { src: string; caption: string }) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  return (
    <div className="mt-3">
      <img src={src} alt={caption} className="max-h-40 rounded-md" onError={() => setVisible(false)} />
      <p className="mt-1 text-xs text-muted-foreground">{caption}</p>
    </div>
  );
}
