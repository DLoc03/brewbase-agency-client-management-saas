import { getTranslations } from "next-intl/server";
import { PageLoadingFrame } from "@/components/ui/Skeleton";

/**
 * FIX-096: route fallback with the real static title/description
 * from the first frame; only the data region is a skeleton, so
 * the header never pushes content down when the page mounts.
 */
export default async function Loading() {
  const t = await getTranslations("BusinessInsights");
  return (
    <PageLoadingFrame
      title={t("title")}
      subtitle={t("subtitle")}
      variant="cards"
    />
  );
}
