import { SkeletonListPage } from "@/components/ui/Skeleton";

/** DEC-046: same-geometry route fallback for the client Portal. */
export default function Loading() {
  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      <SkeletonListPage />
    </main>
  );
}
