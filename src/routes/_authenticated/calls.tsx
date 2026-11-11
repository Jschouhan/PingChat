import { useEffect, useMemo, useState } from "react";

import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, Clock3, Phone, PhoneMissed, Video } from "lucide-react";

import { AppShell } from "@/components/chat/app-shell";
import { CallPanel, type CallMode } from "@/components/chat/call-panel";
import { UserAvatar } from "@/components/chat/user-avatar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useProfile } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { chatAvatarPath, chatTitle } from "@/lib/chat-utils";
import type { CallHistory, ChatOverview } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/calls")({
  head: () => ({
    meta: [
      { title: "Calls — Ping" },
      { name: "description", content: "Start voice and video calls from your Ping conversations." },
      { property: "og:title", content: "Calls — Ping" },
      {
        property: "og:description",
        content: "Start voice and video calls from your Ping conversations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CallsPage,
});

function CallsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeCall, setActiveCall] = useState<{ chat: ChatOverview; mode: CallMode } | null>(null);
  const [callType, setCallType] = useState<"all" | "recent" | "audio" | "video">("all");
  const pageSize = 50;
  const { data: user } = useQuery({
    queryKey: ["calls-user"],
    queryFn: async () => (await supabase.auth.getUser()).data.user,
  });
  const { data: profile } = useProfile(user?.id);
  const { data: chats = [], isLoading } = useQuery({
    queryKey: ["calls-overview"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_chat_overview");
      if (error) throw error;
      return (data ?? []) as ChatOverview[];
    },
  });
  const {
    data: historyPages,
    isLoading: isHistoryLoading,
    isError: isHistoryError,
    error: historyError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["calls-history", user?.id],
    enabled: !!user,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from("call_history")
        .select("*")
        .order("started_at", { ascending: false })
        .range(pageParam, pageParam + pageSize - 1);
      if (error) throw error;
      return (data ?? []) as unknown as CallHistory[];
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === pageSize ? allPages.length * pageSize : undefined,
  });
  const history = useMemo(() => {
    const records = historyPages?.pages.flat() ?? [];
    return [...new Map(records.map((record) => [record.id, record])).values()];
  }, [historyPages]);
  const chatById = useMemo(() => new Map(chats.map((chat) => [chat.chat_id, chat])), [chats]);
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`calls-history:${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "call_history" }, () => {
        void queryClient.invalidateQueries({ queryKey: ["calls-history", user.id] });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, user]);
  const visibleHistory = useMemo(() => {
    if (callType === "audio" || callType === "video") {
      return history.filter((call) => call.call_type === callType);
    }
    if (callType === "recent") {
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      return history.filter((call) => new Date(call.started_at).getTime() >= cutoff);
    }
    return history;
  }, [callType, history]);
  const formatDuration = (seconds: number) => {
    const safeSeconds = Math.max(0, Math.floor(seconds || 0));
    const hours = Math.floor(safeSeconds / 3600);
    const minutes = Math.floor((safeSeconds % 3600) / 60);
    const remainder = safeSeconds % 60;
    return hours > 0
      ? [hours, minutes, remainder].map((part) => part.toString().padStart(2, "0")).join(":")
      : `${minutes.toString().padStart(2, "0")}:${remainder.toString().padStart(2, "0")}`;
  };
  const formatCallTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    if (date.toDateString() === today.toDateString()) return `Today, ${time}`;
    if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`;
    return `${date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}, ${time}`;
  };
  const callStatus = (call: CallHistory) => {
    if (call.status === "missed" || call.status === "declined" || call.status === "rejected") {
      return "Missed";
    }
    if (call.status === "cancelled") return "Cancelled";
    if (call.status === "failed") return "Failed";
    return call.status === "ringing" ? "Unanswered" : "Completed";
  };
  const callDirection = (call: CallHistory) =>
    call.caller_id === user?.id ? "Outgoing" : "Incoming";
  const renderCall = (call: CallHistory) => {
    const chat = chatById.get(call.chat_id);
    const status = callStatus(call);
    const isMissed = status === "Missed";
    const isIncoming = callDirection(call) === "Incoming";
    const duration =
      !isMissed && (call.status === "completed" || call.status === "answered")
        ? ` · ${formatDuration(call.duration_seconds)}`
        : "";
    return (
      <div key={call.id} className="flex items-center gap-3 px-4 py-3">
        <UserAvatar
          bucket={chat?.chat_type === "group" ? "chat-media" : "avatars"}
          path={chat ? chatAvatarPath(chat) : null}
          name={chat ? chatTitle(chat) : "Ping contact"}
          className="h-11 w-11"
        />
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={() =>
            navigate({
              to: "/chat",
              search: { chat: call.chat_id },
            })
          }
        >
          <p className="truncate font-medium">{chat ? chatTitle(chat) : "Conversation"}</p>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            {isMissed ? (
              <PhoneMissed className="h-3.5 w-3.5 text-destructive" />
            ) : isIncoming ? (
              <ArrowDownLeft className="h-3.5 w-3.5 text-primary" />
            ) : (
              <ArrowUpRight className="h-3.5 w-3.5 text-primary" />
            )}
            {isIncoming ? "Incoming" : "Outgoing"} {call.call_type} call · {status}
          </p>
        </button>
        <div className="shrink-0 text-right text-xs text-muted-foreground">
          <p>{formatCallTime(call.started_at)}</p>
          <p className="tabular-nums">
            {duration || <Clock3 className="ml-auto mt-1 h-3.5 w-3.5" />}
          </p>
        </div>
        {call.call_type === "video" ? (
          <Video className="h-4 w-4 shrink-0" />
        ) : (
          <Phone className="h-4 w-4 shrink-0" />
        )}
      </div>
    );
  };

  if (!profile) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Loading calls…
      </div>
    );
  }

  return (
    <AppShell
      active="calls"
      {...(activeCall ? { excludeCallChatId: activeCall.chat.chat_id } : {})}
    >
      <div className="flex h-full min-h-0 flex-col bg-background">
        <header className="border-b bg-card px-5 py-5 md:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Stay connected
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Calls</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Voice and video calls with your conversations.
          </p>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 md:px-8">
          <section className="mx-auto max-w-3xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Call history</h2>
                <p className="text-sm text-muted-foreground">Every call, newest first.</p>
              </div>
              <Button variant="outline" onClick={() => navigate({ to: "/chat" })}>
                Open chats
              </Button>
            </div>
            <Tabs
              value={callType}
              onValueChange={(value) => setCallType(value as typeof callType)}
              className="mb-4"
            >
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="recent">Recent</TabsTrigger>
                <TabsTrigger value="audio">Audio</TabsTrigger>
                <TabsTrigger value="video">Video</TabsTrigger>
              </TabsList>
            </Tabs>
            {isHistoryLoading || isLoading ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Loading call history…
              </p>
            ) : isHistoryError ? (
              <div className="rounded-xl border border-destructive/30 px-5 py-12 text-center">
                <p className="font-medium">Could not load call history</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {historyError instanceof Error ? historyError.message : "Please try again."}
                </p>
              </div>
            ) : visibleHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed px-5 py-12 text-center">
                <Phone className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="mt-3 font-medium">No calls yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Start a call from one of your conversations.
                </p>
              </div>
            ) : (
              <div className="divide-y rounded-xl border bg-card">
                {visibleHistory.map(renderCall)}
                {hasNextPage ? (
                  <div className="p-3 text-center">
                    <Button
                      variant="outline"
                      onClick={() => void fetchNextPage()}
                      disabled={isFetchingNextPage}
                    >
                      {isFetchingNextPage ? "Loading…" : "Load more"}
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
            <div className="mt-8">
              <h2 className="mb-2 font-semibold">Start a call</h2>
              <div className="divide-y rounded-xl border bg-card">
                {chats.map((chat) => (
                  <div key={chat.chat_id} className="flex items-center gap-3 px-4 py-3">
                    <UserAvatar
                      bucket={chat.chat_type === "group" ? "chat-media" : "avatars"}
                      path={chatAvatarPath(chat)}
                      name={chatTitle(chat)}
                      className="h-11 w-11"
                    />
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => navigate({ to: "/chat", search: { chat: chat.chat_id } })}
                    >
                      <p className="truncate font-medium">{chatTitle(chat)}</p>
                      <p className="text-xs text-muted-foreground">
                        {chat.chat_type === "group" ? "Group call" : "Conversation"}
                      </p>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Start voice call with ${chatTitle(chat)}`}
                      onClick={() => setActiveCall({ chat, mode: "audio" })}
                    >
                      <Phone className="h-5 w-5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Start video call with ${chatTitle(chat)}`}
                      onClick={() => setActiveCall({ chat, mode: "video" })}
                    >
                      <Video className="h-5 w-5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
      {activeCall ? (
        <CallPanel
          key={`${activeCall.chat.chat_id}-${activeCall.mode}`}
          chatId={activeCall.chat.chat_id}
          myId={profile.id}
          myName={profile.display_name}
          peerId={activeCall.chat.other_user_id}
          peerName={chatTitle(activeCall.chat)}
          peerAvatar={
            activeCall.chat.chat_type === "group"
              ? chatAvatarPath(activeCall.chat)
              : activeCall.chat.other_avatar_url
          }
          start={activeCall.mode}
          onClosed={() => {
            void queryClient.invalidateQueries({ queryKey: ["calls-history", user?.id] });
            setActiveCall(null);
          }}
        />
      ) : null}
    </AppShell>
  );
}
