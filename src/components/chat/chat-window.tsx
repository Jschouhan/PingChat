import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarPlus,
  Info,
  ExternalLink,
  Languages,
  Loader2,
  MoreVertical,
  Palette,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Phone as PhoneIcon,
  Pin,
  PinOff,
  Search,
  Trash2,
  Video as VideoIcon,
} from "lucide-react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import {
  chatAvatarPath,
  chatTitle,
  formatDayDivider,
  formatLastSeen,
  typePreview,
} from "@/lib/chat-utils";
import { detectMessageType, uploadChatFile, useSignedUrl } from "@/lib/media";
import { playMessageSound } from "@/lib/notify";
import type { CallHistory, ChatMember, ChatMessage, ChatOverview, Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useTranslationPreference } from "@/lib/translation-preference";
import { chatThemePresets } from "@/lib/chat-themes";
import {
  downloadScheduledCallIcs,
  getCalendarProviderUrl,
  toLocalDateTimeInput,
  type ScheduledCallCalendarEvent,
} from "@/lib/scheduled-call-calendar";
import { useTheme } from "@/lib/theme";

import { CallPanel, type CallMode } from "./call-panel";
import { ForwardDialog, InfoSheet } from "./chat-panels";
import { Composer } from "./composer";
import { MessageBubble } from "./message-bubble";
import { MessagesSkeleton } from "./skeletons";
import { UserAvatar } from "./user-avatar";
import { ChatThemeDialog, type ChatThemeSettings } from "./chat-theme-dialog";
import { TranslationLanguagePicker } from "./translation-language-picker";

const MESSAGE_SELECT =
  "*, attachments(*), reactions(*), receipts:message_receipts(user_id, status), sender:profiles!messages_sender_id_fkey(display_name, avatar_url)";

function isMessageExpired(expiresAt: string | null | undefined, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const timestamp = Date.parse(expiresAt);
  return Number.isFinite(timestamp) && timestamp <= now;
}

interface ChatWindowProps {
  chat: ChatOverview;
  profile: Profile;
  onlineIds: Set<string>;
  onBack: () => void;
  onLeftOrDeleted: () => void;
  scheduledCallId?: string;
}

/** The open conversation: header, realtime messages, typing, composer. */
export function ChatWindow({
  chat,
  profile,
  onlineIds,
  onBack,
  onLeftOrDeleted,
  scheduledCallId,
}: ChatWindowProps) {
  const queryClient = useQueryClient();
  const myId = profile.id;
  const chatId = chat.chat_id;
  const isGroup = chat.chat_type === "group";
  const { theme: colorMode } = useTheme();

  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [forwarding, setForwarding] = useState<ChatMessage | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [chatThemeDialogOpen, setChatThemeDialogOpen] = useState(false);
  const [scheduledCallDismissed, setScheduledCallDismissed] = useState(false);
  const [disappearingDialogOpen, setDisappearingDialogOpen] = useState(false);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [scheduleTime, setScheduleTime] = useState("");
  const [scheduleType, setScheduleType] = useState<"audio" | "video">("audio");
  const [scheduleTimeZone, setScheduleTimeZone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  );
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [scheduleCreatedId, setScheduleCreatedId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [startCall, setStartCall] = useState<CallMode | null>(null);
  const [typingMap, setTypingMap] = useState<Map<string, string>>(new Map());
  const [messageSearch, setMessageSearch] = useState("");
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTypingSent = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { targetLanguage, setTargetLanguage } = useTranslationPreference();
  const [translationSettingsOpen, setTranslationSettingsOpen] = useState(false);

  const { data: personalSettings } = useQuery({
    queryKey: ["chat-member-settings", myId, chatId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_member_settings")
        .select(
          "theme, background_image_path, background_position_x, background_position_y, background_zoom, background_fit, background_overlay_opacity",
        )
        .eq("chat_id", chatId)
        .eq("user_id", myId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const customBackgroundUrl = useSignedUrl(
    "chat-backgrounds",
    personalSettings?.background_image_path,
  );
  const {
    data: scheduledCallResult,
    isLoading: scheduledCallLoading,
    isError: scheduledCallError,
  } = useQuery({
    queryKey: ["scheduled-call-link", scheduledCallId],
    enabled: !!scheduledCallId && !scheduledCallDismissed,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_scheduled_call_for_member", {
        _scheduled_call_id: scheduledCallId!,
      });
      if (error) throw error;
      return data?.[0] ?? null;
    },
    retry: 1,
  });
  const scheduledCallLink = scheduledCallResult?.chat_id === chatId ? scheduledCallResult : null;
  const { data: chatSettings } = useQuery({
    queryKey: ["chat-settings", chatId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chats")
        .select("disappearing_after_seconds")
        .eq("id", chatId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const {
    data: messages,
    isLoading,
    isError: messagesFailed,
    refetch: refetchMessages,
  } = useQuery({
    queryKey: ["messages", chatId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select(MESSAGE_SELECT)
        .eq("chat_id", chatId)
        .order("created_at", { ascending: true })
        .limit(400);
      if (error) throw error;
      const loaded = data as unknown as ChatMessage[];
      const byId = new Map(loaded.map((message) => [message.id, message]));

      return loaded.map((message) => {
        const repliedTo = message.reply_to_id ? byId.get(message.reply_to_id) : undefined;
        return {
          ...message,
          attachments: message.attachments ?? [],
          reactions: message.reactions ?? [],
          receipts: message.receipts ?? [],
          reply_to: repliedTo
            ? {
                id: repliedTo.id,
                content: repliedTo.content,
                type: repliedTo.type,
                deleted_at: repliedTo.deleted_at,
                sender: repliedTo.sender ? { display_name: repliedTo.sender.display_name } : null,
              }
            : null,
        };
      });
    },
  });

  useEffect(() => {
    if (!messages?.length) return;
    let timer: number | undefined;
    const removeExpired = (now: number) => {
      queryClient.setQueriesData<ChatMessage[]>({ queryKey: ["messages", chatId] }, (cached) =>
        cached?.filter((message) => !isMessageExpired(message.expires_at, now)),
      );
    };
    const scheduleNext = (now: number) => {
      const nextExpiry = messages.reduce((soonest, message) => {
        if (!message.expires_at) return soonest;
        const timestamp = Date.parse(message.expires_at);
        return Number.isFinite(timestamp) && timestamp > now
          ? Math.min(soonest, timestamp)
          : soonest;
      }, Number.POSITIVE_INFINITY);
      if (!Number.isFinite(nextExpiry)) return;
      timer = window.setTimeout(
        () => {
          const now = Date.now();
          removeExpired(now);
          void queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
          scheduleNext(now);
        },
        Math.max(1, Math.min(nextExpiry - now, 2_147_483_647)),
      );
    };
    const now = Date.now();
    if (messages.some((message) => isMessageExpired(message.expires_at, now))) removeExpired(now);
    scheduleNext(now);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [chatId, messages, queryClient]);

  const { data: callHistory = [] } = useQuery({
    queryKey: ["call-history", chatId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("call_history")
        .select("*")
        .eq("chat_id", chatId)
        .order("created_at", { ascending: true })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as CallHistory[];
    },
  });

  const { data: members } = useQuery({
    queryKey: ["members", chatId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_members")
        .select(
          "*, profile:profiles(id, username, display_name, avatar_url, bio, last_seen, created_at, updated_at)",
        )
        .eq("chat_id", chatId);
      if (error) throw error;
      return data as unknown as ChatMember[];
    },
  });

  const otherMembers = useMemo(
    () => (members ?? []).filter((m) => m.user_id !== myId),
    [members, myId],
  );

  const isAdmin =
    members?.some((member) => member.user_id === myId && member.role === "admin") ?? false;
  useEffect(() => {
    setScheduledCallDismissed(false);
  }, [scheduledCallId]);

  // Realtime: new/edited/deleted messages, receipts, reactions, typing.
  useEffect(() => {
    const channel = supabase
      .channel(`chat:${chatId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: `chat_id=eq.${chatId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ["messages", chatId] });
          void queryClient.invalidateQueries({ queryKey: ["call-history", chatId] });
          void queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_receipts" },
        () => void queryClient.invalidateQueries({ queryKey: ["messages", chatId] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reactions" },
        () => void queryClient.invalidateQueries({ queryKey: ["messages", chatId] }),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_members",
          filter: `chat_id=eq.${chatId}`,
        },
        () => void queryClient.invalidateQueries({ queryKey: ["members", chatId] }),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "chats", filter: `id=eq.${chatId}` },
        () => void queryClient.invalidateQueries({ queryKey: ["chat-settings", chatId] }),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "call_history",
          filter: `chat_id=eq.${chatId}`,
        },
        () => void queryClient.invalidateQueries({ queryKey: ["call-history", chatId] }),
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const p = payload as { userId: string; name: string };
        if (p.userId === myId) return;
        setTypingMap((prev) => new Map(prev).set(p.userId, p.name));
        setTimeout(() => {
          setTypingMap((prev) => {
            const next = new Map(prev);
            next.delete(p.userId);
            return next;
          });
        }, 3500);
      })
      .on("broadcast", { event: "stop_typing" }, ({ payload }) => {
        const p = payload as { userId: string };
        setTypingMap((prev) => {
          const next = new Map(prev);
          next.delete(p.userId);
          return next;
        });
      })
      .subscribe();

    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [chatId, myId, queryClient]);

  // Mark incoming messages read + advance my read position.
  useEffect(() => {
    if (!messages || messages.length === 0) return;
    const unread = messages.filter(
      (m) =>
        m.sender_id !== myId &&
        !m.deleted_at &&
        !(m.receipts ?? []).some((r) => r.user_id === myId && r.status === "read"),
    );
    if (unread.length > 0) {
      void supabase.from("message_receipts").upsert(
        unread.map((m) => ({
          message_id: m.id,
          user_id: myId,
          status: "read" as const,
          updated_at: new Date().toISOString(),
        })),
      );
    }
    void supabase
      .from("chat_members")
      .update({ last_read_at: new Date().toISOString() })
      .eq("chat_id", chatId)
      .eq("user_id", myId)
      .then(() => queryClient.invalidateQueries({ queryKey: ["chat-overview"] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, chatId, myId]);

  // Auto-scroll: jump to bottom on chat switch; follow when near the end.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 200;
    if (nearBottom) el.scrollTop = el.scrollHeight;
  }, [messages?.length]);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatId]);

  function notifyTyping() {
    const now = Date.now();
    if (now - lastTypingSent.current < 2000) return;
    lastTypingSent.current = now;
    void channelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { userId: myId, name: profile.display_name },
    });
  }

  async function notifyMembers(body: string, type: string) {
    const title = isGroup ? chatTitle(chat) : profile.display_name;
    const preview = body || typePreview(type as ChatMessage["type"]);
    await supabase.from("notifications").insert(
      otherMembers.map((m) => ({
        user_id: m.user_id,
        type: "message",
        title,
        body: preview.slice(0, 120),
        chat_id: chatId,
      })),
    );
  }

  async function updatePersonalSettings(patch: Partial<ChatThemeSettings>): Promise<boolean> {
    const { data, error } = await supabase
      .from("chat_member_settings")
      .upsert({ chat_id: chatId, user_id: myId, ...patch }, { onConflict: "chat_id,user_id" })
      .select(
        "theme, background_image_path, background_position_x, background_position_y, background_zoom, background_fit, background_overlay_opacity",
      )
      .single();
    if (error) {
      toast.error("Could not save this chat theme", { description: error.message });
      return false;
    }
    queryClient.setQueryData(["chat-member-settings", myId, chatId], data);
    return true;
  }

  async function changeDisappearingDuration(seconds: number) {
    const { error } = await supabase.rpc("set_chat_disappearing", {
      _chat_id: chatId,
      _seconds: seconds,
    });
    if (error) {
      toast.error("Could not change disappearing messages", { description: error.message });
      return;
    }
    queryClient.setQueryData(["chat-settings", chatId], { disappearing_after_seconds: seconds });
    setDisappearingDialogOpen(false);
    toast.success(
      seconds
        ? "Disappearing messages enabled for new messages"
        : "Disappearing messages turned off",
    );
  }

  function startCallWithPeer(mode: CallMode) {
    setStartCall(mode);
  }

  async function scheduleCall() {
    const date = new Date(scheduleTime);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now() || scheduleBusy) {
      toast.error("Choose a future date and time");
      return;
    }
    setScheduleBusy(true);
    try {
      const callType = scheduleType;
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const { data: callable, error: callableError } = await supabase.rpc("is_chat_callable", {
        _chat_id: chatId,
      });
      if (callableError) throw callableError;
      if (!callable)
        throw new Error("Chat membership, account status, or call permissions changed.");
      const { data, error } = await supabase
        .from("scheduled_calls")
        .insert({
          chat_id: chatId,
          user_id: myId,
          starts_at: date.toISOString(),
          call_type: callType,
          time_zone: timeZone,
        })
        .select("id")
        .single();
      if (error) throw error;
      const calendarEvent: ScheduledCallCalendarEvent = {
        id: data.id,
        chatId,
        chatName: chatTitle(chat),
        startsAt: date.toISOString(),
        callType,
        timeZone,
      };
      setScheduleCreatedId(data.id);
      setScheduleTimeZone(timeZone);
      downloadScheduledCallIcs(calendarEvent);
      await queryClient.invalidateQueries({ queryKey: ["scheduled-calls", myId] });
      toast.success("Scheduled call saved", {
        description:
          "An .ics calendar file was downloaded. You can also add this event to Google Calendar or Outlook.",
      });
    } catch {
      toast.error("Could not schedule call", {
        description: "Check your connection and try again.",
      });
    } finally {
      setScheduleBusy(false);
    }
  }

  function openScheduledCalendar(provider: "google" | "outlook") {
    if (!scheduleCreatedId) return;
    const date = new Date(scheduleTime);
    if (!Number.isFinite(date.getTime())) return;
    const url = getCalendarProviderUrl(
      {
        id: scheduleCreatedId,
        chatId,
        chatName: chatTitle(chat),
        startsAt: date.toISOString(),
        callType: scheduleType,
        timeZone: scheduleTimeZone,
      },
      provider,
    );
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function handleSend(text: string, files: File[]) {
    setSending(true);
    try {
      if (editing) {
        const { error } = await supabase
          .from("messages")
          .update({ content: text, edited_at: new Date().toISOString() })
          .eq("id", editing.id);
        if (error) throw error;
        setEditing(null);
        return;
      }

      if (files.length > 0) {
        for (let i = 0; i < files.length; i++) {
          const file = files[i]!;
          const uploaded = await uploadChatFile(chatId, file);
          const msgType = detectMessageType(file.type);
          const { data: msg, error } = await supabase
            .from("messages")
            .insert({
              chat_id: chatId,
              sender_id: myId,
              content: i === 0 ? text : "",
              type: msgType,
              reply_to_id: replyTo?.id ?? null,
            })
            .select("id")
            .single();
          if (error) throw error;
          const { error: attError } = await supabase
            .from("attachments")
            .insert({ message_id: msg.id, ...uploaded });
          if (attError) throw attError;
        }
        await notifyMembers(text, detectMessageType(files[0]!.type));
      } else {
        const { error } = await supabase.from("messages").insert({
          chat_id: chatId,
          sender_id: myId,
          content: text,
          type: "text",
          reply_to_id: replyTo?.id ?? null,
        });
        if (error) throw error;
        await notifyMembers(text, "text");
      }

      setReplyTo(null);
      void channelRef.current?.send({
        type: "broadcast",
        event: "stop_typing",
        payload: { userId: myId },
      });
      await queryClient.invalidateQueries({ queryKey: ["messages", chatId] });
      await queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
    } catch (e) {
      toast.error("Message failed to send", {
        description: e instanceof Error ? e.message : "Please try again.",
      });
    } finally {
      setSending(false);
    }
  }

  function CallHistoryEntry({ call, myId }: { call: CallHistory; myId: string }) {
    const isMissed =
      call.status === "missed" || call.status === "rejected" || call.status === "declined";
    const isIncoming = call.caller_id !== myId;
    const Icon = isMissed ? PhoneMissed : isIncoming ? PhoneIncoming : PhoneOutgoing;
    const label =
      call.status === "completed" || call.status === "answered"
        ? isIncoming
          ? "Incoming"
          : "Outgoing"
        : call.status === "missed"
          ? "Missed"
          : call.status === "rejected" || call.status === "declined"
            ? "Rejected"
            : call.status === "cancelled"
              ? "Cancelled"
              : "Failed";
    const duration =
      call.status === "completed" || call.status === "answered"
        ? `${Math.floor(call.duration_seconds / 60)
            .toString()
            .padStart(2, "0")}:${(call.duration_seconds % 60).toString().padStart(2, "0")}`
        : null;
    const time = new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(call.started_at));

    return (
      <div className="my-1 flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5">
        <Icon className={cn("h-5 w-5 shrink-0", isMissed ? "text-destructive" : "text-primary")} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">
            {call.call_type === "video" ? "Video call" : "Audio call"} · {label}
          </p>
          <p className="text-xs text-muted-foreground">
            {time}
            {duration ? ` · ${duration}` : ""}
          </p>
        </div>
        {call.call_type === "video" ? (
          <VideoIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <PhoneIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
      </div>
    );
  }

  async function handleDelete(message: ChatMessage) {
    const { error } = await supabase
      .from("messages")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", message.id);
    if (error) toast.error("Could not delete message");
    else {
      await queryClient.invalidateQueries({ queryKey: ["messages", chatId] });
      await queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
    }
  }

  async function handleReact(message: ChatMessage, emoji: string) {
    const mine = (message.reactions ?? []).find((r) => r.user_id === myId && r.emoji === emoji);
    const { error } = mine
      ? await supabase.from("reactions").delete().eq("id", mine.id)
      : await supabase.from("reactions").insert({ message_id: message.id, user_id: myId, emoji });
    if (error) toast.error("Could not add reaction");
    else await queryClient.invalidateQueries({ queryKey: ["messages", chatId] });
  }

  async function togglePin() {
    const { error } = await supabase
      .from("chat_members")
      .update({ pinned_at: chat.pinned_at ? null : new Date().toISOString() })
      .eq("chat_id", chatId)
      .eq("user_id", myId);
    if (error) toast.error("Could not update pin");
    else await queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
  }

  function jumpTo(messageId: string) {
    const el = document.getElementById(`msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-2", "ring-primary/50", "rounded-2xl");
      setTimeout(() => el.classList.remove("ring-2", "ring-primary/50", "rounded-2xl"), 1600);
    }
  }

  const typingNames = [...typingMap.values()];
  const normalizedSearch = messageSearch.trim().toLowerCase();
  const availableMessages = (messages ?? []).filter(
    (message) => !isMessageExpired(message.expires_at),
  );
  const visibleMessages = normalizedSearch
    ? availableMessages.filter((message) => {
        const replyText = message.reply_to?.content ?? "";
        return `${message.content} ${replyText}`.toLowerCase().includes(normalizedSearch);
      })
    : availableMessages;
  const online = !isGroup && chat.other_user_id ? onlineIds.has(chat.other_user_id) : false;
  const subtitle = typingNames.length
    ? isGroup
      ? `${typingNames[0]}${typingNames.length > 1 ? ` +${typingNames.length - 1}` : ""} typing…`
      : "typing…"
    : isGroup
      ? `${(members ?? []).length} members`
      : online
        ? "online"
        : chat.other_last_seen
          ? formatLastSeen(chat.other_last_seen)
          : "";

  const timeline: Array<
    { kind: "call"; item: CallHistory } | { kind: "message"; item: ChatMessage }
  > = [
    ...(normalizedSearch ? [] : callHistory).map((call) => ({ kind: "call" as const, item: call })),
    ...visibleMessages.map((message) => ({ kind: "message" as const, item: message })),
  ].sort((a, b) => {
    const aTime = a.kind === "call" ? a.item.created_at : a.item.created_at;
    const bTime = b.kind === "call" ? b.item.created_at : b.item.created_at;
    return new Date(aTime).getTime() - new Date(bTime).getTime();
  });

  // Build day-divider + bubble sequence.
  const rows: {
    key: string;
    divider?: string;
    message?: ChatMessage;
    call?: CallHistory;
  }[] = [];
  let lastDay = "";
  for (const entry of timeline) {
    const item = entry.item;
    const day = formatDayDivider(item.created_at);
    if (day !== lastDay) {
      lastDay = day;
      rows.push({ key: `day-${day}-${item.id}`, divider: day });
    }
    if (entry.kind === "call") {
      rows.push({ key: `call-${entry.item.id}`, call: entry.item });
    } else {
      rows.push({ key: entry.item.id, message: entry.item });
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex min-h-14 items-center gap-1.5 border-b bg-panel px-1.5 py-2 sm:gap-2 sm:px-3 md:px-4">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={onBack}
          aria-label="Back to chats"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-0.5 text-left transition-colors hover:bg-accent/60 sm:gap-3"
        >
          <UserAvatar
            bucket={isGroup ? "chat-media" : "avatars"}
            path={chatAvatarPath(chat)}
            name={chatTitle(chat)}
            online={online}
          />
          <div className="min-w-0">
            <p className="truncate font-semibold">{chatTitle(chat)}</p>
            <p
              className={cn(
                "truncate text-xs",
                typingNames.length || online ? "font-medium text-primary" : "text-muted-foreground",
              )}
            >
              {subtitle}
            </p>
          </div>
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="text-primary hover:bg-primary/10"
          onClick={() => setStartCall("video")}
          aria-label={isGroup ? "Group video call" : "Video call"}
        >
          <VideoIcon className="h-5 w-5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-primary hover:bg-primary/10"
          onClick={() => setStartCall("audio")}
          aria-label={isGroup ? "Group voice call" : "Voice call"}
        >
          <PhoneIcon className="h-5 w-5" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="hidden md:inline-flex"
          onClick={() => void togglePin()}
          aria-label={chat.pinned_at ? "Unpin chat" : "Pin chat"}
        >
          {chat.pinned_at ? (
            <PinOff className="h-5 w-5 text-primary" />
          ) : (
            <Pin className="h-5 w-5" />
          )}
        </Button>
        <Button
          variant={messageSearch ? "secondary" : "ghost"}
          size="icon"
          onClick={() => setMessageSearch((value) => (value ? "" : " "))}
          aria-label={messageSearch ? "Close message search" : "Search messages"}
        >
          <Search className="h-5 w-5" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setInfoOpen(true)}
          aria-label="Chat info"
        >
          <Info className="h-5 w-5" />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Chat menu">
              <MoreVertical className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setInfoOpen(true)}>
              <Info className="mr-2 h-4 w-4" />
              {isGroup ? "Group info" : "Contact info"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setChatThemeDialogOpen(true)}>
              <Palette className="mr-2 h-4 w-4" /> Chat theme
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDisappearingDialogOpen(true)}>
              <Trash2 className="mr-2 h-4 w-4" /> Disappearing messages
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                setScheduleCreatedId(null);
                setScheduleTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
                setScheduleDialogOpen(true);
              }}
            >
              <CalendarPlus className="mr-2 h-4 w-4" /> Schedule call
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void togglePin()}>
              {chat.pinned_at ? (
                <PinOff className="mr-2 h-4 w-4" />
              ) : (
                <Pin className="mr-2 h-4 w-4" />
              )}
              {chat.pinned_at ? "Unpin conversation" : "Pin conversation"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setChatThemeDialogOpen(true)}>
              <Palette className="mr-2 h-4 w-4" />
              Chat theme
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setTranslationSettingsOpen(true)}>
              <Languages className="mr-2 h-4 w-4" />
              Translation language
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => setInfoOpen(true)}
              className="text-destructive focus:text-destructive"
            >
              {isGroup ? "Leave or delete group" : "Close"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {messageSearch ? (
        <div className="flex items-center gap-2 border-b bg-panel px-3 py-2 md:px-4">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            autoFocus
            value={messageSearch.trimStart()}
            onChange={(event) => setMessageSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setMessageSearch("");
            }}
            placeholder="Search messages in this chat"
            aria-label="Search messages in this chat"
            className="h-8 border-none bg-muted focus-visible:ring-1"
          />
          <span className="shrink-0 text-xs text-muted-foreground">
            {normalizedSearch ? `${visibleMessages.length} found` : "Type to search"}
          </span>
        </div>
      ) : null}
      <ChatThemeDialog
        open={chatThemeDialogOpen}
        onOpenChange={setChatThemeDialogOpen}
        userId={myId}
        settings={personalSettings}
        onSave={updatePersonalSettings}
      />
      <Dialog
        open={!!scheduledCallId && !scheduledCallDismissed}
        onOpenChange={(open) => {
          if (!open) setScheduledCallDismissed(true);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Scheduled PingChat call</DialogTitle>
            <DialogDescription>
              This link is checked against chat membership, account status, and call availability.
              It will not start a call until you choose Start.
            </DialogDescription>
          </DialogHeader>
          {scheduledCallLoading ? (
            <p className="text-sm text-muted-foreground">Checking scheduled call…</p>
          ) : scheduledCallError || !scheduledCallLink ? (
            <p className="text-sm text-destructive">
              This scheduled call is invalid, cancelled, expired, or unavailable to your account.
            </p>
          ) : (
            <div className="space-y-1 rounded-lg border p-3 text-sm">
              <p className="font-medium">
                {scheduledCallLink.call_type === "video" ? "Video call" : "Voice call"} ·{" "}
                {new Date(scheduledCallLink.starts_at).toLocaleString([], {
                  timeZone: scheduledCallLink.time_zone,
                })}
              </p>
              <p className="text-xs text-muted-foreground">{chatTitle(chat)}</p>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setScheduledCallDismissed(true)}>
              Close
            </Button>
            {scheduledCallLink ? (
              <Button
                type="button"
                onClick={() => {
                  startCallWithPeer(scheduledCallLink.call_type === "video" ? "video" : "audio");
                  setScheduledCallDismissed(true);
                }}
              >
                Start {scheduledCallLink.call_type === "video" ? "video" : "voice"} call
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={disappearingDialogOpen} onOpenChange={setDisappearingDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Disappearing messages</DialogTitle>
            <DialogDescription>
              Applies to new messages in this chat.{" "}
              {isGroup && !isAdmin ? "Only group admins can change this setting." : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {[
              { label: "Off", seconds: 0 },
              { label: "1 hour", seconds: 3600 },
              { label: "24 hours", seconds: 86400 },
              { label: "7 days", seconds: 604800 },
              { label: "90 days", seconds: 7776000 },
            ].map((option) => (
              <Button
                key={option.seconds}
                variant={
                  (chatSettings?.disappearing_after_seconds ?? 0) === option.seconds
                    ? "default"
                    : "outline"
                }
                className="justify-start"
                disabled={isGroup && !isAdmin}
                onClick={() => void changeDisappearingDuration(option.seconds)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={scheduleDialogOpen}
        onOpenChange={(open) => !scheduleBusy && setScheduleDialogOpen(open)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Schedule a call</DialogTitle>
            <DialogDescription>
              Saves a private scheduled call and offers calendar links. No call starts until you
              choose to start it.
            </DialogDescription>
          </DialogHeader>
          {scheduleCreatedId ? (
            <div className="space-y-3 rounded-lg border p-3">
              <p className="text-sm font-medium">Scheduled call saved for your account.</p>
              <p className="text-xs text-muted-foreground">
                The downloaded calendar file includes a unique PingChat link. Calendar providers can
                open through your browser.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => openScheduledCalendar("google")}
                >
                  <ExternalLink className="mr-2 h-4 w-4" /> Google Calendar
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => openScheduledCalendar("outlook")}
                >
                  <ExternalLink className="mr-2 h-4 w-4" /> Outlook
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="scheduled-call-time">Date and time</Label>
                <Input
                  id="scheduled-call-time"
                  type="datetime-local"
                  min={toLocalDateTimeInput(new Date())}
                  value={scheduleTime}
                  onChange={(event) => setScheduleTime(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Local time zone:{" "}
                  {Intl.DateTimeFormat().resolvedOptions().timeZone || "device time"}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={scheduleType === "audio" ? "default" : "outline"}
                  onClick={() => setScheduleType("audio")}
                >
                  Voice
                </Button>
                <Button
                  type="button"
                  variant={scheduleType === "video" ? "default" : "outline"}
                  onClick={() => setScheduleType("video")}
                >
                  Video
                </Button>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setScheduleDialogOpen(false)}
              disabled={scheduleBusy}
            >
              {scheduleCreatedId ? "Done" : "Cancel"}
            </Button>
            {!scheduleCreatedId ? (
              <Button onClick={() => void scheduleCall()} disabled={scheduleBusy || !scheduleTime}>
                {scheduleBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null} Add to
                calendar
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={translationSettingsOpen} onOpenChange={setTranslationSettingsOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Translation language</DialogTitle>
            <DialogDescription>
              Choose the language used when you translate a message. This preference is saved on
              this device. Message text is sent to your configured self-hosted LibreTranslate
              service and is not added to Ping chat history.
            </DialogDescription>
          </DialogHeader>
          <TranslationLanguagePicker value={targetLanguage} onChange={setTargetLanguage} />
          <p className="text-xs text-muted-foreground">
            Available models: English, Hindi, Bengali, and Urdu. Other languages are not offered
            unless compatible Argos models are installed.
          </p>
        </DialogContent>
      </Dialog>

      <div
        ref={scrollRef}
        className="chat-wallpaper min-h-0 flex-1 overflow-y-auto overscroll-contain chat-scrollbar"
        style={(() => {
          const preset = chatThemePresets.find(
            (item) => item.value === (personalSettings?.theme ?? "default"),
          );
          const style: CSSProperties = {
            backgroundColor: preset?.[colorMode] ?? (colorMode === "dark" ? "#20211f" : "#f3ead7"),
          };
          if (customBackgroundUrl) {
            const opacity = personalSettings?.background_overlay_opacity ?? 0.3;
            style.backgroundImage = `linear-gradient(rgba(15, 23, 42, ${opacity}), rgba(15, 23, 42, ${opacity})), url("${customBackgroundUrl}")`;
            style.backgroundPosition = `${personalSettings?.background_position_x ?? 50}% ${personalSettings?.background_position_y ?? 50}%`;
            style.backgroundSize =
              (personalSettings?.background_zoom ?? 1) === 1
                ? (personalSettings?.background_fit ?? "cover")
                : `${(personalSettings?.background_zoom ?? 1) * 100}% auto`;
            style.backgroundRepeat = "no-repeat";
          }
          return style;
        })()}
      >
        {isLoading ? (
          <MessagesSkeleton />
        ) : messagesFailed ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-sm text-muted-foreground">Messages could not be loaded.</p>
            <Button variant="outline" onClick={() => void refetchMessages()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="mx-auto flex max-w-4xl flex-col gap-1.5 px-2 py-3 sm:px-3 sm:py-4 md:px-6">
            {rows.length === 0 ? (
              <p className="py-16 text-center text-sm text-muted-foreground">
                {normalizedSearch
                  ? "No messages match your search."
                  : "No messages yet — say hello 👋"}
              </p>
            ) : (
              rows.map((row) =>
                row.divider ? (
                  <div key={row.key} className="my-2 flex justify-center">
                    <span className="rounded-full bg-system-bubble px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm">
                      {row.divider}
                    </span>
                  </div>
                ) : row.call ? (
                  <CallHistoryEntry key={row.key} call={row.call} myId={myId} />
                ) : (
                  <MessageBubble
                    key={row.key}
                    message={row.message!}
                    mine={row.message!.sender_id === myId}
                    isGroup={isGroup}
                    myId={myId}
                    otherMembers={otherMembers.length}
                    targetLanguage={targetLanguage}
                    onReply={setReplyTo}
                    onForward={setForwarding}
                    onEdit={setEditing}
                    onDelete={(m) => void handleDelete(m)}
                    onReact={(m, e) => void handleReact(m, e)}
                    onJumpTo={jumpTo}
                  />
                ),
              )
            )}
            {typingNames.length > 0 ? (
              <div className="flex justify-start">
                <div className="typing-dots rounded-2xl rounded-bl-md bg-bubble-in px-4 py-3 shadow-sm">
                  <span className="mx-0.5 h-2 w-2 rounded-full bg-muted-foreground" />
                  <span className="mx-0.5 h-2 w-2 rounded-full bg-muted-foreground" />
                  <span className="mx-0.5 h-2 w-2 rounded-full bg-muted-foreground" />
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <Composer
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        editing={editing}
        onCancelEdit={() => setEditing(null)}
        sending={sending}
        onSend={(text, files) => void handleSend(text, files)}
        onTyping={notifyTyping}
      />

      <CallPanel
        chatId={chatId}
        myId={myId}
        myName={profile.display_name}
        peerId={chat.other_user_id}
        peerName={chatTitle(chat)}
        peerAvatar={isGroup ? chatAvatarPath(chat) : chat.other_avatar_url}
        start={startCall}
        onClosed={() => setStartCall(null)}
      />

      <ForwardDialog
        message={forwarding}
        chats={queryClient.getQueryData<ChatOverview[]>(["chat-overview"]) ?? []}
        myId={myId}
        onClose={() => setForwarding(null)}
        onDone={() => void queryClient.invalidateQueries({ queryKey: ["chat-overview"] })}
      />
      <InfoSheet
        chat={chat}
        members={members ?? []}
        messages={messages ?? []}
        myId={myId}
        online={online}
        open={infoOpen}
        onOpenChange={setInfoOpen}
        onLeftOrDeleted={onLeftOrDeleted}
      />
      {sending ? (
        <span className="sr-only" role="status">
          <Loader2 className="animate-spin" /> Sending…
          {void playMessageSound /* noop reference to keep import used */}
        </span>
      ) : null}
    </div>
  );
}
