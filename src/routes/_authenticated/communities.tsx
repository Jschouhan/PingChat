import { useMemo } from "react";

import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus, UsersRound } from "lucide-react";

import { AppShell } from "@/components/chat/app-shell";
import { NewChatDialog } from "@/components/chat/new-chat-dialog";
import { UserAvatar } from "@/components/chat/user-avatar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { chatAvatarPath, chatTitle } from "@/lib/chat-utils";
import type { ChatOverview } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/communities")({
  head: () => ({
    meta: [
      { title: "Communities — Ping" },
      {
        name: "description",
        content: "Create and manage the Ping groups where your communities connect.",
      },
      { property: "og:title", content: "Communities — Ping" },
      {
        property: "og:description",
        content: "Create and manage the Ping groups where your communities connect.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CommunitiesPage,
});

function CommunitiesPage() {
  const navigate = useNavigate();
  const { data: user } = useQuery({
    queryKey: ["communities-user"],
    queryFn: async () => (await supabase.auth.getUser()).data.user,
  });
  const { data: chats = [], isLoading } = useQuery({
    queryKey: ["communities-overview"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_chat_overview");
      if (error) throw error;
      return (data ?? []) as ChatOverview[];
    },
  });
  const groups = useMemo(() => chats.filter((chat) => chat.chat_type === "group"), [chats]);

  if (!user)
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Loading communities…
      </div>
    );

  return (
    <AppShell active="communities">
      <div className="flex h-full min-h-0 flex-col bg-background">
        <header className="flex items-center justify-between border-b bg-card px-5 py-5 md:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Together, in one place
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Communities</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Your private groups and shared spaces.
            </p>
          </div>
          <NewChatDialog
            myId={user.id}
            defaultTab="group"
            trigger={
              <Button size="sm">
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New group</span>
              </Button>
            }
          />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 md:px-8">
          <section className="mx-auto max-w-3xl">
            {isLoading ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Loading groups…</p>
            ) : groups.length === 0 ? (
              <div className="rounded-xl border border-dashed px-5 py-14 text-center">
                <UsersRound className="mx-auto h-9 w-9 text-muted-foreground" />
                <p className="mt-3 font-medium">No communities yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Create a group to bring people together.
                </p>
              </div>
            ) : (
              <div className="divide-y rounded-xl border bg-card">
                {groups.map((group) => (
                  <button
                    key={group.chat_id}
                    type="button"
                    onClick={() => navigate({ to: "/chat", search: { chat: group.chat_id } })}
                    className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-accent"
                  >
                    <UserAvatar
                      bucket="chat-media"
                      path={chatAvatarPath(group)}
                      name={chatTitle(group)}
                      className="h-12 w-12"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{chatTitle(group)}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">
                        {group.unread_count > 0
                          ? `${group.unread_count} unread message${group.unread_count === 1 ? "" : "s"}`
                          : "Open community chat"}
                      </span>
                    </span>
                    <UsersRound className="h-5 w-5 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
