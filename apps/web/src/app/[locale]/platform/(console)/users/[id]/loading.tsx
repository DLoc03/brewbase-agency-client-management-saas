import { SkeletonDetailPage } from "@/components/ui/Skeleton";

/** FIX-096: reserve exact detail-header geometry. */
export default function Loading() {
  return (
    <div className="w-full px-6 py-8">
      <SkeletonDetailPage />
    </div>
  );
}
