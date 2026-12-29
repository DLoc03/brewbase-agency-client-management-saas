import { getTranslations } from "next-intl/server";
import { PageLoadingFrame } from "@/components/ui/Skeleton";

/** FIX-096: real static title/description from the first frame. */
export default async function Loading() {
  const t = await getTranslations("Platform.overview");
  return (
    <div className="w-full px-6 py-8">
      <PageLoadingFrame
        title={t("title")}
        subtitle={t("subtitle")}
        variant="cards"
      />
    </div>
  );
}
