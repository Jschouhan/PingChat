import { useCallback, type ReactNode } from "react";

import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle, Phone, Settings, UsersRound } from "lucide-react";

import { useAuthUser } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import type { ChatOverview } from "@/lib/types";
import { chatAvatarPath, chatTitle } from "@/lib/chat-utils";
import { BrandMark } from "./brand";
import { CallPanel } from "./call-panel";
import { useLanguage } from "@/lib/language";

type AppSection = "chats" | "calls" | "communities" | "settings";

const navItems: Array<{
  section: AppSection;
  label: "chats" | "calls" | "communities" | "settings";
  to: "/chat" | "/calls" | "/communities" | "/settings";
  icon: typeof MessageCircle;
}> = [
  { section: "chats", label: "chats", to: "/chat", icon: MessageCircle },
  { section: "calls", label: "calls", to: "/calls", icon: Phone },
  { section: "communities", label: "communities", to: "/communities", icon: UsersRound },
  { section: "settings", label: "settings", to: "/settings", icon: Settings },
];

export function AppShell({
  active,
  children,
  excludeCallChatId,
}: {
  active: AppSection;
  children: ReactNode;
  excludeCallChatId?: string;
}) {
  const { t } = useLanguage();
  const onIncomingCallClosed = useCallback(() => undefined, []);
  const { user } = useAuthUser();
  const { data: profile } = useQuery({
    queryKey: ["app-shell-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url")
        .eq("id", user!.id)
        .single();
      if (error) throw error;
      return data;
    },
  });
  const { data: chats = [] } = useQuery({
    queryKey: ["app-shell-call-chats", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_chat_overview");
      if (error) throw error;
      return (data ?? []) as ChatOverview[];
    },
  });

  return (
    <div className="flex h-[100dvh] min-h-0 flex-col overflow-hidden bg-background md:flex-row">
      <nav
        aria-label="Primary"
        className="order-2 flex h-[calc(4rem+env(safe-area-inset-bottom))] shrink-0 items-center justify-around border-t bg-card px-2 pb-[env(safe-area-inset-bottom)] md:order-1 md:h-full md:w-20 md:flex-col md:justify-start md:gap-6 md:border-t-0 md:border-r md:px-2 md:py-5 lg:w-24"
      >
        <Link to="/chat" aria-label="Ping chats" className="hidden md:block">
          <BrandMark className="h-11 w-11 rounded-2xl" />
        </Link>
        <div className="flex w-full items-center justify-around gap-1 md:flex-col md:gap-2">
          {navItems.map(({ section, label, to, icon: Icon }) => (
            <Link
              key={section}
              to={to}
              activeProps={{ className: "bg-primary/10 text-primary md:shadow-sm" }}
              className="flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-muted-foreground transition-[background-color,color,transform] hover:bg-accent hover:text-foreground active:scale-95 md:w-full md:flex-none"
              aria-current={active === section ? "page" : undefined}
            >
              <Icon className="h-5 w-5" />
              <span className="max-w-full truncate text-[10px] font-medium md:text-[11px]">
                {t(label)}
              </span>
            </Link>
          ))}
        </div>
      </nav>
      <main className="order-1 min-h-0 min-w-0 flex-1 md:order-2">{children}</main>
      {profile
        ? chats
            .filter((chat) => chat.chat_id !== excludeCallChatId)
            .map((chat) => (
              <CallPanel
                key={`incoming-${chat.chat_id}`}
                chatId={chat.chat_id}
                myId={profile.id}
                myName={profile.display_name}
                peerId={chat.other_user_id}
                peerName={chatTitle(chat)}
                peerAvatar={
                  chat.chat_type === "group" ? chatAvatarPath(chat) : chat.other_avatar_url
                }
                start={null}
                onClosed={onIncomingCallClosed}
              />
            ))
        : null}
    </div>
  );
}
