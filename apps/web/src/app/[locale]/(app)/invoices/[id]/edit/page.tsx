"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/i18n/routing";
import { useAuth } from "@/lib/auth";
import { useTranslations } from "next-intl";
import { getInvoice, type Invoice } from "@/lib/invoices/api";
import { InvoiceForm } from "@/components/invoices/InvoiceForm";
import { Forbidden } from "@/components/ui/Forbidden";
import { Skeleton } from "@/components/ui/Skeleton";

export default function EditInvoicePage() {
  const params = useParams();
  const id = Number(params?.id);
  const router = useRouter();
  const { session, isLoading } = useAuth();
  const t = useTranslations("Finance");

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notEditable, setNotEditable] = useState(false);
  const [forbidden, setForbidden] = useState(false);

  const canUpdate = !!session?.user.permissions.includes("invoices.update");

  useEffect(() => {
    if (!session || !canUpdate || !id) return;
    getInvoice(id)
      .then((inv) => {
        if (inv.status !== "draft") {
          setNotEditable(true);
        }
        setInvoice(inv);
      })
      .catch((e) => {
        const err = e as { code?: string; message?: string; status?: number };
        if (err.status === 403) {
          setForbidden(true);
          return;
        }
        if (err.code === "INVOICE_NOT_EDITABLE") {
          setNotEditable(true);
          setLoadError(t("errors.INVOICE_NOT_EDITABLE"));
        } else {
          setLoadError(e instanceof Error ? e.message : t("errors.loadFailed"));
        }
      });
  }, [id, t, session, canUpdate]);

  if (isLoading) {
    // FIX-096 static frame: title immediately, form skeleton.
    return (
      <div className="space-y-6" aria-busy="true">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t("editTitle")}</h1>
        </div>
        <div className="space-y-4 rounded-card bg-card shadow-soft p-5">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }
  if (!session || !canUpdate || !id || forbidden) {
    return <Forbidden />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{t("editTitle")}</h1>
      </div>

      {notEditable && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {t("errors.INVOICE_NOT_EDITABLE")}
        </div>
      )}

      {loadError && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      )}

      {!notEditable && invoice && (
        <InvoiceForm
          mode="edit"
          invoice={invoice}
          onSuccess={() => router.push(`/invoices/${id}`)}
        />
      )}
    </div>
  );
}
