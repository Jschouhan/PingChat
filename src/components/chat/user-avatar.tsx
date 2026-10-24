import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useSignedUrl, type MediaBucket } from "@/lib/media";
import { cn } from "@/lib/utils";

interface UserAvatarProps {
  bucket?: MediaBucket;
  path: string | null | undefined;
  name: string;
  online?: boolean;
  className?: string;
  fallbackClassName?: string;
}

/** Avatar backed by a private-bucket signed URL, with optional presence dot. */
export function UserAvatar({
  bucket = "avatars",
  path,
  name,
  online,
  className,
  fallbackClassName,
}: UserAvatarProps) {
  const url = useSignedUrl(bucket, path);
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="relative shrink-0">
      <Avatar className={cn("h-10 w-10", className)}>
        {url ? <AvatarImage src={url} alt={name} className="object-cover" /> : null}
        <AvatarFallback
          className={cn("bg-primary/15 font-semibold text-primary", fallbackClassName)}
        >
          {initials || "?"}
        </AvatarFallback>
      </Avatar>
      {online ? (
        <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-card bg-online" />
      ) : null}
    </div>
  );
}
