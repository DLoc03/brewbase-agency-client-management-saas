import { SkeletonListPage } from "@/components/ui/Skeleton";

/** DEC-046: same-geometry route fallback for the Platform Console. */
export default function Loading() {
  return (
    <div className="px-4 py-6 md:px-6 lg:px-8">
      <SkeletonListPage />
    </div>
  );
}
