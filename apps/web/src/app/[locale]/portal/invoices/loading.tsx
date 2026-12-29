import { getTranslations } from "next-intl/server";
import { PageLoadingFrame } from "@/components/ui/Skeleton";

/** FIX-096: real static title/description from the first frame. */
export default async function Loading() {
  const t = await getTranslations("Portal.invoices");
  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-4 pb-10 sm:px-6 lg:px-8">
      <PageLoadingFrame
        title={t("title")}
        subtitle={t("subtitle")}
        variant="list"
        titleClassName="text-2xl font-bold tracking-tight text-slate-900"
        subtitleClassName="mt-1 text-sm text-slate-600"
      />
    </main>
  );
}
