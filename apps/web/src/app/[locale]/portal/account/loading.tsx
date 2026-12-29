import { getTranslations } from "next-intl/server";
import { PageLoadingFrame } from "@/components/ui/Skeleton";

/** FIX-096: real static title/description from the first frame. */
export default async function Loading() {
  const t = await getTranslations("Portal.account");
  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      <PageLoadingFrame
        title={t("title")}
        subtitle={t("subtitle")}
        variant="form"
        titleClassName="text-2xl font-bold tracking-tight text-slate-900"
        subtitleClassName="mt-1 text-sm text-slate-600"
      />
    </main>
  );
}
