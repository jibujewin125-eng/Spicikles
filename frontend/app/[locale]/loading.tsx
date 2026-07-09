import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <Skeleton className="w-[30%] h-8 mb-2" />
      <Skeleton className="w-[20%] h-4 mb-8" />
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-6 bg-card border border-border rounded-xl">
            <div className="bg-muted/30 animate-pulse h-4 w-2/5 mb-3 rounded" />
            <div className="bg-muted/30 animate-pulse h-8 w-3/5 mb-2 rounded" />
            <div className="bg-muted/30 animate-pulse h-4 w-1/3 rounded" />
          </div>
        ))}
      </div>
      <div className="bg-muted/30 animate-pulse h-[300px] rounded-xl" />
    </div>
  );
}
