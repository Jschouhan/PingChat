import { useEffect, useRef } from "react";

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { ChatWindow } from "@/components/chat/chat-window";
import { NoChatSelected } from "@/components/chat/empty-state";
import { AppShell } from "@/components/chat/app-shell";
import { useAuthUser, useProfile } from "@/hooks/use-auth";
import { usePresence } from "@/hooks/use-presence";
import { supabase } from "@/integrations/supabase/client";
import { ensureDirectChat } from "@/lib/ensure-chat";
import {
  ensureNotificationPermission,
  playMessageSound,
  showBrowserNotification,
} from "@/lib/notify";
import type { AppNotification, ChatOverview } from "@/lib/types";
import { cn } from "@/lib/utils";

const searchSchema = (
  search: Record<string, unknown>,
): {
  chat?: string | undefined;
  invite?: string | undefined;
  scheduledCall?: string | undefined;
} => ({
  chat: typeof search["chat"] === "string" ? search["chat"] : undefined,
  invite: typeof search["invite"] === "string" ? search["invite"] : undefined,
  scheduledCall: typeof search["scheduledCall"] === "string" ? search["scheduledCall"] : undefined,
});

export const Route = createFileRoute("/_authenticated/chat")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Chats — Ping" },
      {
        name: "description",
        content:
          "Your real-time conversations: direct messages, groups, media, reactions and more.",
      },
      { property: "og:title", content: "Chats — Ping" },
      {
        property: "og:description",
        content:
          "Your real-time conversations: direct messages, groups, media, reactions and more.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChatPage,
});

function ChatPage() {
  const { chat: activeChatId, invite, scheduledCall } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuthUser();
  const {
    data: profile,
    isLoading: profileLoading,
    error: profileError,
    refetch: refetchProfile,
  } = useProfile(user?.id);
  const onlineIds = usePresence(user?.id);

  const {
    data: chats,
    isLoading,
    error: chatsError,
    refetch: refetchChats,
  } = useQuery({
    queryKey: ["chat-overview", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_chat_overview");
      if (error) throw error;
      return (data ?? []) as ChatOverview[];
    },
    refetchInterval: 60_000,
  });

  const { data: memberships } = useQuery({
    queryKey: ["chat-membership-preferences", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_members")
        .select("chat_id, archived_at, locked_at")
        .eq("user_id", user?.id ?? "");
      if (error) throw error;
      return data ?? [];
    },
  });

  const chatsWithPreferences = chats?.map((chat) => {
    const membership = memberships?.find((item) => item.chat_id === chat.chat_id);
    return {
      ...chat,
      archived_at: membership?.archived_at ?? null,
      locked_at: membership?.locked_at ?? null,
    };
  });

  const activeChat = chatsWithPreferences?.find((c) => c.chat_id === activeChatId);

  function selectChat(chatId: string) {
    void navigate({ to: "/chat", search: { chat: chatId } });
  }
  function clearChat() {
    void navigate({ to: "/chat", search: {} });
  }

  // If the open chat disappears (left/deleted), drop the selection.
  useEffect(() => {
    if (chatsWithPreferences && activeChatId && !activeChat) clearChat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatsWithPreferences, activeChatId, activeChat]);

  // Consume an invite link (?invite=<userId>): connect both sides in a 1:1
  // chat and notify the inviter that their link worked.
  const inviteHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || !profile || !invite || invite === user.id) return;
    if (inviteHandledRef.current === invite) return;
    inviteHandledRef.current = invite;

    void (async () => {
      try {
        const chatId = await ensureDirectChat(user.id, invite);
        const { data: inviter } = await supabase
          .from("profiles")
          .select("display_name")
          .eq("id", invite)
          .maybeSingle();
        void supabase.from("notifications").insert({
          user_id: invite,
          type: "invite_accepted",
          title: "Your invite was accepted",
          body: `${profile.display_name} joined Ping from your invite link — say hi!`,
          chat_id: chatId,
        });
        await queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
        toast.success(
          inviter?.display_name
            ? `You're connected with ${inviter.display_name}`
            : "Invite accepted — you're connected",
        );
        void navigate({
          to: "/chat",
          search: { chat: chatId },
          replace: true,
        });
      } catch {
        toast.error("Couldn't complete the invite connection");
        void navigate({ to: "/chat", search: {}, replace: true });
      }
    })();
  }, [user, profile, invite, navigate, queryClient]);

  // Global realtime channel: incoming messages, notifications, membership changes.
  useEffect(() => {
    if (!user) return;

    // Browser notifications need a user gesture — ask on first interaction.
    const askPermission = () => {
      void ensureNotificationPermission();
      window.removeEventListener("pointerdown", askPermission);
    };
    window.addEventListener("pointerdown", askPermission);

    const channel = supabase
      .channel(`global:${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const row = payload.new as {
            id: string;
            chat_id: string;
            sender_id: string | null;
          };
          void queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
          if (row.sender_id && row.sender_id !== user.id) {
            // Acknowledge delivery so the sender's ticks advance.
            void supabase.from("message_receipts").upsert(
              {
                message_id: row.id,
                user_id: user.id,
                status: "delivered" as const,
              },
              { onConflict: "message_id,user_id", ignoreDuplicates: true },
            );
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const n = payload.new as AppNotification;
          playMessageSound();
          toast(n.title, {
            description: n.body ?? undefined,
            action: n.chat_id
              ? { label: "Open", onClick: () => selectChat(n.chat_id!) }
              : undefined,
          });
          showBrowserNotification(n.title, n.body ?? "", () => {
            if (n.chat_id) selectChat(n.chat_id);
          });
          void queryClient.invalidateQueries({ queryKey: ["notifications"] });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_members",
          filter: `user_id=eq.${user.id}`,
        },
        () => void queryClient.invalidateQueries({ queryKey: ["chat-overview"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chats" },
        () => void queryClient.invalidateQueries({ queryKey: ["chat-overview"] }),
      )
      .subscribe();

    return () => {
      window.removeEventListener("pointerdown", askPermission);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (authLoading || profileLoading || !user) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-pulse-ring rounded-xl bg-primary" />
          <p className="text-sm text-muted-foreground">Loading Ping…</p>
        </div>
      </div>
    );
  }

  if (profileError || !profile) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background px-6">
        <div className="flex max-w-md flex-col items-center gap-3 text-center">
          <p className="text-lg font-semibold">We couldn’t finish setting up your account</p>
          <p className="text-sm text-muted-foreground">
            {profileError instanceof Error
              ? profileError.message
              : "Your sign-in worked, but your profile could not be loaded."}
          </p>
          <Button onClick={() => void refetchProfile()}>Try again</Button>
        </div>
      </div>
    );
  }

  return (
    <AppShell active="chats" {...(activeChatId ? { excludeCallChatId: activeChatId } : {})}>
      <div className="flex h-full min-h-0 overflow-hidden">
        <aside
          className={cn(
            "w-full min-w-0 shrink-0 border-r md:w-72 lg:w-80 xl:w-[360px]",
            activeChatId ? "hidden md:block" : "block",
          )}
        >
          <ChatSidebar
            profile={profile}
            chats={chatsWithPreferences}
            loading={isLoading}
            chatsError={chatsError}
            onRetryChats={() => void refetchChats()}
            activeChatId={activeChatId}
            onlineIds={onlineIds}
            onSelect={selectChat}
          />
        </aside>
        <main className={cn("min-w-0 flex-1", activeChatId ? "block" : "hidden md:block")}>
          {activeChat ? (
            <ChatWindow
              key={activeChat.chat_id}
              chat={activeChat}
              profile={profile}
              onlineIds={onlineIds}
              onBack={clearChat}
              onLeftOrDeleted={clearChat}
              {...(scheduledCall ? { scheduledCallId: scheduledCall } : {})}
            />
          ) : (
            <NoChatSelected />
          )}
        </main>
      </div>
    </AppShell>
  );
}
