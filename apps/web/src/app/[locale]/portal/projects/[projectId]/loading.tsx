import { SkeletonDetailPage } from "@/components/ui/Skeleton";

/** FIX-096: reserve exact detail-header geometry. */
export default function Loading() {
  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      <SkeletonDetailPage />
    </main>
  );
}
