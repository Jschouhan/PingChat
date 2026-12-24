import { useMemo, useState } from "react";

import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LogOut,
  Moon,
  MoreVertical,
  Search,
  Settings,
  SquarePen,
  Sun,
  UserRound,
  Archive,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { chatTitle } from "@/lib/chat-utils";
import { ensureDirectChat } from "@/lib/ensure-chat";
import { useTheme } from "@/lib/theme";
import type { ChatOverview, Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";
import { MoreFeaturesDialog } from "./more-features-dialog";

import { BrandMark } from "./brand";
import { ChatListItem } from "./chat-list-item";
import { NewChatDialog } from "./new-chat-dialog";
import { NoChatsYet, NoSearchResults } from "./empty-state";
import { NotificationsPopover } from "./notifications-popover";
import { ProfileDialog } from "./profile-dialog";
import { SettingsSheet } from "./settings-sheet";
import { ChatListSkeleton } from "./skeletons";
import { UserAvatar } from "./user-avatar";

interface ChatSidebarProps {
  profile: Profile;
  chats: ChatOverview[] | undefined;
  loading: boolean;
  chatsError?: unknown;
  onRetryChats?: () => void;
  activeChatId: string | undefined;
  onlineIds: Set<string>;
  onSelect: (chatId: string) => void;
}

/** Conversation list column: brand header, search, chats, user menu. */
export function ChatSidebar({
  profile,
  chats,
  loading,
  chatsError,
  onRetryChats,
  activeChatId,
  onlineIds,
  onSelect,
}: ChatSidebarProps) {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const cleanSearch = search.trim().replace(/^@/, "");
  const { data: people, isFetching: searchingPeople } = useQuery({
    queryKey: ["sidebar-user-search", cleanSearch, profile.id],
    enabled: cleanSearch.length >= 2,
    queryFn: async () => {
      const filters = [
        `username.ilike.%${cleanSearch.replace(/[%_,]/g, " ")}%`,
        `display_name.ilike.%${cleanSearch.replace(/[%_,]/g, " ")}%`,
      ];
      if (/^[0-9a-f-]{36}$/i.test(cleanSearch)) {
        filters.push(`id.eq.${cleanSearch}`);
      }
      const { data, error } = await supabase
        .from("profiles")
        .select("id,username,display_name,avatar_url,bio,last_seen")
        .or(filters.join(","))
        .neq("id", profile.id)
        .limit(8);
      if (error) throw error;
      return data as Profile[];
    },
  });

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return chats ?? [];
    return (chats ?? []).filter((c) => chatTitle(c).toLowerCase().includes(term));
  }, [chats, search]);

  const sortChats = (items: ChatOverview[]) =>
    [...items].sort((a, b) => {
      if (!!a.pinned_at !== !!b.pinned_at) return a.pinned_at ? -1 : 1;
      return (
        new Date(b.last_created_at ?? b.last_message_at).getTime() -
        new Date(a.last_created_at ?? a.last_message_at).getTime()
      );
    });
  const activeChats = sortChats(filtered.filter((chat) => !chat.archived_at));
  const archivedChats = sortChats(filtered.filter((chat) => !!chat.archived_at));

  async function toggleArchive(chat: ChatOverview) {
    const { error } = await supabase
      .from("chat_members")
      .update({ archived_at: chat.archived_at ? null : new Date().toISOString() })
      .eq("chat_id", chat.chat_id)
      .eq("user_id", profile.id);
    if (error) {
      toast.error("Could not update archive");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
    await queryClient.invalidateQueries({ queryKey: ["chat-membership-preferences", profile.id] });
  }

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  async function openPerson(person: Profile) {
    try {
      const chatId = await ensureDirectChat(profile.id, person.id);
      await queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
      setSearch("");
      onSelect(chatId);
    } catch (error) {
      toast.error("Could not open chat", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <header className="flex min-h-14 items-center gap-2 border-b bg-panel px-3 py-2.5">
        <BrandMark className="h-8 w-8" />
        <span className="text-lg font-bold tracking-tight">Ping</span>
        <div className="ml-auto flex items-center gap-0.5">
          <NotificationsPopover userId={profile.id} onOpenChat={onSelect} />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Ping AI and smart tools"
            onClick={() => setFeaturesOpen(true)}
          >
            <Sparkles className="h-5 w-5" />
          </Button>
          <NewChatDialog
            myId={profile.id}
            trigger={
              <Button variant="outline" size="sm" className="h-8">
                New chat
              </Button>
            }
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Menu">
                <MoreVertical className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onSelect={() => setProfileOpen(true)}>
                <UserRound className="mr-2 h-4 w-4" /> Edit profile
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={toggleTheme}>
                {theme === "dark" ? (
                  <Sun className="mr-2 h-4 w-4" />
                ) : (
                  <Moon className="mr-2 h-4 w-4" />
                )}
                {theme === "dark" ? "Light mode" : "Dark mode"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
                <Settings className="mr-2 h-4 w-4" /> Settings
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setFeaturesOpen(true)}>
                <SquarePen className="mr-2 h-4 w-4" /> More features
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => void handleSignOut()}
                className="text-destructive focus:text-destructive"
              >
                <LogOut className="mr-2 h-4 w-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Your profile"
            className="ml-1 rounded-full transition-opacity hover:opacity-80"
          >
            <UserAvatar path={profile.avatar_url} name={profile.display_name} className="h-9 w-9" />
          </button>
        </div>
      </header>

      <div className="border-b px-3 py-2.5">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchChats")}
            className="rounded-full border-none bg-muted pl-9 focus-visible:ring-1"
            aria-label="Search chats"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto chat-scrollbar">
        {cleanSearch.length >= 2 && (searchingPeople || (people?.length ?? 0) > 0) ? (
          <div className="border-b p-2">
            <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Add users</p>
            {searchingPeople ? (
              <p className="px-2 py-3 text-sm text-muted-foreground">Searching users…</p>
            ) : (
              people?.map((person) => (
                <Button
                  key={person.id}
                  type="button"
                  variant="ghost"
                  className="h-auto w-full justify-start gap-3 px-2 py-2"
                  onClick={() => void openPerson(person)}
                >
                  <UserAvatar path={person.avatar_url} name={person.display_name} />
                  <span className="min-w-0 text-left">
                    <span className="block truncate text-sm font-medium">
                      {person.display_name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      @{person.username}
                    </span>
                  </span>
                </Button>
              ))
            )}
          </div>
        ) : null}
        {loading ? (
          <ChatListSkeleton />
        ) : chatsError ? (
          <div className="flex flex-col items-center gap-3 px-5 py-8 text-center">
            <p className="text-sm text-muted-foreground">Conversations could not be loaded.</p>
            <Button variant="outline" size="sm" onClick={onRetryChats}>
              Retry
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          search.trim() ? (
            <NoSearchResults term={search.trim()} />
          ) : (
            <NoChatsYet />
          )
        ) : (
          <div className="flex flex-col gap-1 p-2">
            {activeChats.map((chat) => (
              <ChatListItem
                key={chat.chat_id}
                chat={chat}
                active={chat.chat_id === activeChatId}
                myId={profile.id}
                online={chat.other_user_id ? onlineIds.has(chat.other_user_id) : false}
                onClick={() => onSelect(chat.chat_id)}
                archived={false}
                onArchive={() => void toggleArchive(chat)}
              />
            ))}
            {archivedChats.length > 0 ? (
              <>
                <Button
                  variant="ghost"
                  className="mt-2 justify-start gap-2 text-muted-foreground"
                  onClick={() => setShowArchived((value) => !value)}
                >
                  <Archive className="h-4 w-4" />
                  Archived ({archivedChats.length})
                </Button>
                {showArchived
                  ? archivedChats.map((chat) => (
                      <ChatListItem
                        key={chat.chat_id}
                        chat={chat}
                        active={chat.chat_id === activeChatId}
                        myId={profile.id}
                        online={chat.other_user_id ? onlineIds.has(chat.other_user_id) : false}
                        onClick={() => onSelect(chat.chat_id)}
                        archived
                        onArchive={() => void toggleArchive(chat)}
                      />
                    ))
                  : null}
              </>
            ) : null}
          </div>
        )}
      </div>

      <SettingsSheet
        profile={profile}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onEditProfile={() => setProfileOpen(true)}
      />
      <ProfileDialog profile={profile} open={profileOpen} onOpenChange={setProfileOpen} />
      <MoreFeaturesDialog
        myId={profile.id}
        open={featuresOpen}
        onOpenChange={setFeaturesOpen}
        onSettings={() => {
          setFeaturesOpen(false);
          setSettingsOpen(true);
        }}
      />
    </div>
  );
}
