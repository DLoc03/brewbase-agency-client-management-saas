import { SkeletonDetailPage } from "@/components/ui/Skeleton";

/** FIX-096: entity title is data; reserve its exact header
 * geometry so the real header swaps in without pushing. */
export default function Loading() {
  return <SkeletonDetailPage />;
}
