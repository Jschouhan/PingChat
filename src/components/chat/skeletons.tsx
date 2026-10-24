import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Placeholder rows while the chat list loads. */
export function ChatListSkeleton() {
  return (
    <div className="flex flex-col gap-1 p-2" aria-label="Loading chats">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg px-3 py-3">
          <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/4" />
          </div>
          <Skeleton className="h-3 w-8" />
        </div>
      ))}
    </div>
  );
}

/** Placeholder bubbles while messages load. */
export function MessagesSkeleton() {
  return (
    <div className="flex flex-col gap-3 px-4 py-6 md:px-10" aria-label="Loading messages">
      {[false, true, true, false, true, false, false, true].map((mine, i) => (
        <div key={i} className={cn("flex", mine ? "justify-end" : "justify-start")}>
          <Skeleton
            className={cn(
              "h-11 rounded-2xl",
              i % 3 === 0 ? "w-56" : i % 3 === 1 ? "w-40" : "w-64",
              mine ? "rounded-br-md" : "rounded-bl-md",
            )}
          />
        </div>
      ))}
    </div>
  );
}
