"use client";

import { useAuth } from "@/lib/auth";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { InvoiceForm } from "@/components/invoices/InvoiceForm";
import { Forbidden } from "@/components/ui/Forbidden";
import { Skeleton } from "@/components/ui/Skeleton";

export default function NewInvoicePage() {
  const { session, isLoading } = useAuth();
  const router = useRouter();
  const t = useTranslations("Finance");

  const canCreate = !!session?.user.permissions.includes("invoices.create");
  if (isLoading) {
    // FIX-096 static frame: title/description immediately, form skeleton.
    return (
      <div className="space-y-6" aria-busy="true">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {t("actions.newInvoice")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="space-y-4 rounded-card bg-card shadow-soft p-5">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }
  if (!session || !canCreate) {
    return <Forbidden />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          {t("actions.newInvoice")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("subtitle")}
        </p>
      </div>
      <InvoiceForm mode="create" onSuccess={() => router.push("/invoices")} />
    </div>
  );
}
