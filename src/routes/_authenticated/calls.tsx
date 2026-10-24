import { useMemo, useState } from "react";

import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Phone, Video } from "lucide-react";

import { AppShell } from "@/components/chat/app-shell";
import { CallPanel, type CallMode } from "@/components/chat/call-panel";
import { UserAvatar } from "@/components/chat/user-avatar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useProfile } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { chatAvatarPath, chatTitle } from "@/lib/chat-utils";
import type { ChatOverview } from "@/lib/types";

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
  const [activeCall, setActiveCall] = useState<{ chat: ChatOverview; mode: CallMode } | null>(null);
  const [callType, setCallType] = useState<"all" | "recent" | "audio" | "video">("all");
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
  const visibleChats = useMemo(() => chats, [chats]);

  if (!profile) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Loading calls…
      </div>
    );
  }

  return (
    <AppShell active="calls">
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
                <h2 className="font-semibold">Recent conversations</h2>
                <p className="text-sm text-muted-foreground">Choose a person or group to call.</p>
              </div>
              <Button variant="outline" onClick={() => navigate({ to: "/chat" })}>
                Open chats
              </Button>
            </div>
            <Tabs value={callType} onValueChange={(value) => setCallType(value as typeof callType)} className="mb-4">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="recent">Recent</TabsTrigger>
                <TabsTrigger value="audio">Audio</TabsTrigger>
                <TabsTrigger value="video">Video</TabsTrigger>
              </TabsList>
            </Tabs>
            {isLoading ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Loading conversations…
              </p>
            ) : visibleChats.length === 0 ? (
              <div className="rounded-xl border border-dashed px-5 py-12 text-center">
                <Phone className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="mt-3 font-medium">No conversations to call yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Start a chat first, then call from here.
                </p>
              </div>
            ) : (
              <div className="divide-y rounded-xl border bg-card">
                {visibleChats.map((chat) => (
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
            )}
          </section>
        </div>
      </div>
      {activeCall ? (
        <CallPanel
          key={`${activeCall.chat.chat_id}-${activeCall.mode}`}
          chatId={activeCall.chat.chat_id}
          myId={profile.id}
          myName={profile.display_name}
          peerName={chatTitle(activeCall.chat)}
          peerAvatar={
            activeCall.chat.chat_type === "group"
              ? chatAvatarPath(activeCall.chat)
              : activeCall.chat.other_avatar_url
          }
          start={activeCall.mode}
          onClosed={() => setActiveCall(null)}
        />
      ) : null}
    </AppShell>
  );
}
