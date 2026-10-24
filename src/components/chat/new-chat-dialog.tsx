import { useState } from "react";

import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, MessageCircle, Search, Smartphone, Users, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { ensureDirectChat } from "@/lib/ensure-chat";
import type { Profile } from "@/lib/types";

import { UserAvatar } from "./user-avatar";

/** Escape characters that are special in Postgres ILIKE patterns. */
function sanitizeTerm(term: string): string {
  return term.replace(/[%_,]/g, " ").trim();
}

/** Digits-only version of the term — used to match phone numbers. */
function phoneDigits(term: string): string {
  return term.replace(/[^0-9]/g, "");
}

function useUserSearch(term: string, myId: string | undefined) {
  const clean = sanitizeTerm(term);
  const digits = phoneDigits(term);
  return useQuery({
    queryKey: ["user-search", clean, digits],
    enabled: !!myId && (clean.length >= 2 || digits.length >= 6),
    queryFn: async () => {
      const found = new Map<string, Profile>();

      if (clean.length >= 2) {
        const { data, error } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url, bio, last_seen")
          .or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`)
          .neq("id", myId!)
          .limit(20);
        if (error) throw error;
        for (const row of data ?? []) found.set(row.id, { ...row, phone: null } as Profile);
      }

      // Phone numbers are private: only an exact-match lookup is allowed.
      if (digits.length >= 6) {
        const { data, error } = await supabase.rpc("find_profile_by_phone", {
          _phone: digits,
        });
        if (error) throw error;
        for (const row of data ?? []) found.set(row.id, { ...row, phone: digits } as Profile);
      }

      return [...found.values()];
    },
  });
}

/** Shown when a searched phone number isn't registered — invite them to Ping. */
function PhoneInviteCard({ digits, myId }: { digits: string; myId: string }) {
  const link = `${window.location.origin}/chat?invite=${myId}`;
  const message = `Hey! Join me on Ping — a fast, private chat app. Sign up with this link and we'll be connected automatically: ${link}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Invite link copied");
    } catch {
      toast.error("Couldn't copy the link", { description: link });
    }
  }

  function openWhatsApp() {
    window.location.href = `whatsapp://send?phone=${digits}&text=${encodeURIComponent(message)}`;
  }

  return (
    <div className="mx-1 rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 text-center">
      <p className="text-sm font-medium">No one on Ping with +{digits} yet</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Invite them — you'll be connected automatically when they join.
      </p>
      <div className="mt-3 flex flex-col gap-2">
        <Button size="sm" onClick={() => void copyLink()}>
          <Copy className="mr-2 h-4 w-4" /> Copy invite link
        </Button>
        <Button size="sm" variant="outline" onClick={openWhatsApp}>
          <MessageCircle className="mr-2 h-4 w-4" /> Invite via WhatsApp
        </Button>
        <Button size="sm" variant="outline" asChild>
          <a href={`sms:+${digits}?&body=${encodeURIComponent(message)}`}>
            <Smartphone className="mr-2 h-4 w-4" /> Invite via SMS
          </a>
        </Button>
      </div>
    </div>
  );
}

interface NewChatDialogProps {
  myId: string;
  trigger: React.ReactNode;
  defaultTab?: "direct" | "group";
}

/** Compose dialog: start a 1:1 chat or create a group. */
export function NewChatDialog({ myId, trigger, defaultTab = "direct" }: NewChatDialogProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const { data: results, isFetching } = useUserSearch(search, myId);
  const [busy, setBusy] = useState(false);

  const [groupName, setGroupName] = useState("");
  const [groupSearch, setGroupSearch] = useState("");
  const { data: groupResults } = useUserSearch(groupSearch, myId);
  const [picked, setPicked] = useState<Profile[]>([]);

  function reset() {
    setSearch("");
    setGroupName("");
    setGroupSearch("");
    setPicked([]);
  }

  async function openDirectChat(other: Profile) {
    setBusy(true);
    try {
      const chatId = await ensureDirectChat(myId, other.id);
      await queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
      setOpen(false);
      reset();
      navigate({ to: "/chat", search: { chat: chatId } });
    } catch (e) {
      toast.error("Could not open chat", {
        description: e instanceof Error ? e.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function createGroup() {
    if (!groupName.trim() || picked.length === 0) return;
    setBusy(true);
    try {
      const { data: chatId, error } = await supabase.rpc("create_group_chat", {
        _name: groupName.trim(),
        _member_ids: picked.map((profile) => profile.id),
      });
      if (error) throw error;
      if (!chatId) throw new Error("Group could not be created");

      await queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
      toast.success(`Group “${groupName.trim()}” created`);
      setOpen(false);
      reset();
      navigate({ to: "/chat", search: { chat: chatId } });
    } catch (e) {
      toast.error("Could not create group", {
        description: e instanceof Error ? e.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  function renderResults(
    users: Profile[] | undefined,
    onPick: (p: Profile) => void,
    excludeIds?: Set<string>,
  ) {
    if (!users) return null;
    const visible = excludeIds ? users.filter((u) => !excludeIds.has(u.id)) : users;
    if (visible.length === 0) {
      return <p className="px-3 py-6 text-center text-sm text-muted-foreground">No users found</p>;
    }
    return (
      <div className="flex flex-col">
        {visible.map((u) => (
          <button
            key={u.id}
            type="button"
            onClick={() => onPick(u)}
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-accent"
          >
            <UserAvatar path={u.avatar_url} name={u.display_name} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{u.display_name}</p>
              <p className="truncate text-xs text-muted-foreground">
                @{u.username}
                {u.phone ? ` · ${u.phone}` : ""}
              </p>
            </div>
          </button>
        ))}
      </div>
    );
  }

  const pickedIds = new Set(picked.map((p) => p.id));

  // Phone-number search with no registered match → offer to invite them.
  const searchDigits = phoneDigits(search);
  const hasPhoneMatch = (results ?? []).some(
    (u) => u.phone && phoneDigits(u.phone) === searchDigits,
  );
  const showPhoneInvite = searchDigits.length >= 6 && !isFetching && !hasPhoneMatch;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) reset();
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New conversation</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue={defaultTab}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="direct">Direct message</TabsTrigger>
            <TabsTrigger value="group">
              <Users className="mr-1.5 h-4 w-4" /> Group
            </TabsTrigger>
          </TabsList>

          <TabsContent value="direct" className="space-y-3 pt-3">
            <div className="relative">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, username, or phone number…"
                className="pl-9"
                autoFocus
              />
            </div>
            <div className="max-h-72 overflow-y-auto chat-scrollbar">
              {isFetching ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">Searching…</p>
              ) : (
                renderResults(results, (u) => void openDirectChat(u))
              )}
              {search.trim().length < 2 ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  Type a name, @username, or phone number (with country code) to find people
                </p>
              ) : null}
            </div>
            {showPhoneInvite ? <PhoneInviteCard digits={searchDigits} myId={myId} /> : null}
          </TabsContent>

          <TabsContent value="group" className="space-y-3 pt-3">
            <Input
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name"
              maxLength={60}
            />
            {picked.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {picked.map((p) => (
                  <span
                    key={p.id}
                    className="flex items-center gap-1 rounded-full bg-primary/10 py-1 pr-1 pl-3 text-xs font-medium text-primary"
                  >
                    {p.display_name}
                    <button
                      type="button"
                      aria-label={`Remove ${p.display_name}`}
                      onClick={() => setPicked((prev) => prev.filter((x) => x.id !== p.id))}
                      className="rounded-full p-0.5 hover:bg-primary/20"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <div className="relative">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={groupSearch}
                onChange={(e) => setGroupSearch(e.target.value)}
                placeholder="Add members by name, username, or phone…"
                className="pl-9"
              />
            </div>
            <div className="max-h-48 overflow-y-auto chat-scrollbar">
              {renderResults(
                groupResults,
                (u) => {
                  setPicked((prev) => [...prev, u]);
                  setGroupSearch("");
                },
                pickedIds,
              )}
            </div>
            <Button
              className="w-full"
              disabled={!groupName.trim() || picked.length === 0 || busy}
              onClick={() => void createGroup()}
            >
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Create group ({picked.length} member{picked.length === 1 ? "" : "s"})
            </Button>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
