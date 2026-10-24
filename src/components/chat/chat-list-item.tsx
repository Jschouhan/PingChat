import { Archive, ArchiveRestore, Lock, Pin } from "lucide-react";

import type { ChatOverview } from "@/lib/types";
import { chatAvatarPath, chatTitle, formatListTime, messageListPreview } from "@/lib/chat-utils";
import { cn } from "@/lib/utils";

import { UserAvatar } from "./user-avatar";

interface ChatListItemProps {
  chat: ChatOverview;
  active: boolean;
  myId: string | undefined;
  online: boolean;
  onClick: () => void;
  archived?: boolean;
  onArchive?: () => void;
}

/** One row in the conversation list: avatar, title, preview, unread badge. */
export function ChatListItem({
  chat,
  active,
  myId,
  online,
  onClick,
  archived = false,
  onArchive,
}: ChatListItemProps) {
  const isDirect = chat.chat_type === "direct";
  const hasUnread = chat.unread_count > 0;

  return (
    <div
      className={cn(
        "group flex items-center rounded-xl transition-[background-color,transform] active:scale-[0.99]",
        active ? "bg-accent shadow-sm" : "hover:bg-accent/60",
      )}
    >
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left"
      >
        <UserAvatar
          bucket={isDirect ? "avatars" : "chat-media"}
          path={chatAvatarPath(chat)}
          name={chatTitle(chat)}
          online={isDirect && online}
          className="h-12 w-12"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate font-medium text-foreground">{chatTitle(chat)}</span>
            <span
              className={cn(
                "shrink-0 text-xs",
                hasUnread ? "font-semibold text-primary" : "text-muted-foreground",
              )}
            >
              {chat.last_created_at
                ? formatListTime(chat.last_created_at)
                : formatListTime(chat.last_message_at)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <span className="truncate text-sm text-muted-foreground">
              {messageListPreview(chat, myId)}
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              {chat.pinned_at ? (
                <Pin className="h-3.5 w-3.5 fill-muted-foreground text-muted-foreground" />
              ) : null}
              {chat.locked_at ? <Lock className="h-3.5 w-3.5 text-primary" /> : null}
              {hasUnread ? (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                  {chat.unread_count > 99 ? "99+" : chat.unread_count}
                </span>
              ) : null}
            </span>
          </div>
        </div>
      </button>
      {onArchive ? (
        <button
          type="button"
          className="mr-2 rounded-md p-2 text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100"
          aria-label={archived ? `Unarchive ${chatTitle(chat)}` : `Archive ${chatTitle(chat)}`}
          onClick={(event) => {
            event.stopPropagation();
            onArchive();
          }}
        >
          {archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
        </button>
      ) : null}
    </div>
  );
}
