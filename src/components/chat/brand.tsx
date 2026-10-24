import { MessageCircle } from "lucide-react";

import { cn } from "@/lib/utils";

/** Ping brand mark — a filled chat bubble. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-sm",
        className,
      )}
    >
      <MessageCircle className="h-5 w-5 fill-primary-foreground text-primary-foreground" />
    </div>
  );
}
