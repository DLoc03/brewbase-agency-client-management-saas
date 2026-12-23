import { SkeletonListPage } from "@/components/ui/Skeleton";

/**
 * DEC-046: route-segment fallback so the content frame (title,
 * filter bar, table geometry) is on screen from the first frame
 * of a navigation, before the page chunk mounts and its own
 * cold-load skeleton takes over at the same geometry.
 */
export default function Loading() {
  return <SkeletonListPage />;
}
