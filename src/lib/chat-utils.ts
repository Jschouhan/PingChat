import { differenceInCalendarDays, format, isToday, isYesterday } from "date-fns";

import type { ChatOverview, MessageType } from "./types";

/** Deterministic key for a 1:1 chat so each pair of users shares exactly one. */
export function directKey(a: string, b: string): string {
  return [a, b].sort().join(":");
}

export function chatTitle(
  chat: Pick<ChatOverview, "chat_type" | "name" | "other_display_name">,
): string {
  return chat.chat_type === "group"
    ? (chat.name ?? "Group chat")
    : (chat.other_display_name ?? "Unknown user");
}

/** Storage path for a chat's avatar (group avatar or the peer's avatar). */
export function chatAvatarPath(
  chat: Pick<ChatOverview, "chat_type" | "avatar_url" | "other_avatar_url">,
): string | null {
  return chat.chat_type === "group" ? chat.avatar_url : chat.other_avatar_url;
}

export function formatListTime(iso: string): string {
  const d = new Date(iso);
  if (isToday(d)) return format(d, "HH:mm");
  if (isYesterday(d)) return "Yesterday";
  if (differenceInCalendarDays(new Date(), d) < 7) return format(d, "EEEE");
  return format(d, "dd/MM/yyyy");
}

export function formatMessageTime(iso: string): string {
  return format(new Date(iso), "HH:mm");
}

export function formatDayDivider(iso: string): string {
  const d = new Date(iso);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "EEEE, d MMMM yyyy");
}

export function formatLastSeen(iso: string): string {
  const d = new Date(iso);
  if (isToday(d)) return `last seen today at ${format(d, "HH:mm")}`;
  if (isYesterday(d)) return `last seen yesterday at ${format(d, "HH:mm")}`;
  return format(d, "dd/MM/yyyy 'at' HH:mm");
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function typePreview(type: MessageType | null | undefined): string {
  switch (type) {
    case "image":
      return "📷 Photo";
    case "video":
      return "🎥 Video";
    case "audio":
      return "🎤 Voice message";
    case "file":
      return "📎 File";
    default:
      return "";
  }
}

/** One-line preview of the latest message for the sidebar list. */
export function messageListPreview(chat: ChatOverview, myId: string | undefined): string {
  if (!chat.last_created_at) return "No messages yet";
  if (chat.last_deleted_at) return "This message was deleted";
  const base =
    chat.last_type && chat.last_type !== "text"
      ? typePreview(chat.last_type)
      : (chat.last_content ?? "");
  return chat.last_sender_id === myId ? `You: ${base}` : base;
}

/** Consistent per-user accent color for sender names in group chats. */
const SENDER_HUES = [160, 200, 260, 320, 20, 60, 100, 280, 340, 180];
export function senderColorClass(userId: string | null): string {
  if (!userId) return "text-muted-foreground";
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  const hue = SENDER_HUES[hash % SENDER_HUES.length];
  return `[color:oklch(0.62_0.14_${hue})] dark:[color:oklch(0.72_0.14_${hue})]`;
}
