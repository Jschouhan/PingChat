import { useState } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  Check,
  FileText,
  Image,
  Link2,
  Loader2,
  LogOut,
  Share2,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { formatLastSeen, typePreview } from "@/lib/chat-utils";
import { getSignedUrl, uploadGroupAvatar } from "@/lib/media";
import type { Attachment, ChatMember, ChatMessage, ChatOverview, Profile } from "@/lib/types";

import { UserAvatar } from "./user-avatar";

// ---------------------------------------------------------------------------
// Forward dialog — pick conversations to forward a message into.
// ---------------------------------------------------------------------------

interface ForwardDialogProps {
  message: ChatMessage | null;
  chats: ChatOverview[];
  myId: string;
  onClose: () => void;
  onDone: () => void;
}

export function ForwardDialog({ message, chats, myId, onClose, onDone }: ForwardDialogProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function forward() {
    if (!message || selected.size === 0) return;
    setBusy(true);
    try {
      for (const chatId of selected) {
        const { data: inserted, error } = await supabase
          .from("messages")
          .insert({
            chat_id: chatId,
            sender_id: myId,
            content: message.content,
            type: message.type,
            forwarded_from_id: message.forwarded_from_id ?? message.id,
          })
          .select("id")
          .single();
        if (error) throw error;
        if (message.attachments.length > 0) {
          const { error: attError } = await supabase.from("attachments").insert(
            message.attachments.map((a: Attachment) => ({
              message_id: inserted.id,
              file_path: a.file_path,
              file_name: a.file_name,
              file_size: a.file_size,
              mime_type: a.mime_type,
            })),
          );
          if (attError) throw attError;
        }
      }
      toast.success(`Forwarded to ${selected.size} chat${selected.size === 1 ? "" : "s"}`);
      setSelected(new Set());
      onDone();
      onClose();
    } catch (e) {
      toast.error("Could not forward message", {
        description: e instanceof Error ? e.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!message} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Forward message to…</DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-72">
          <div className="flex flex-col gap-1 pr-3">
            {chats.map((c) => {
              const title =
                c.chat_type === "group"
                  ? (c.name ?? "Group chat")
                  : (c.other_display_name ?? "Unknown");
              return (
                <label
                  key={c.chat_id}
                  className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent"
                >
                  <Checkbox
                    checked={selected.has(c.chat_id)}
                    onCheckedChange={() => toggle(c.chat_id)}
                  />
                  <UserAvatar
                    bucket={c.chat_type === "direct" ? "avatars" : "chat-media"}
                    path={c.chat_type === "direct" ? c.other_avatar_url : c.avatar_url}
                    name={title}
                    className="h-9 w-9"
                  />
                  <span className="truncate text-sm font-medium">{title}</span>
                </label>
              );
            })}
          </div>
        </ScrollArea>
        <DialogFooter>
          <Button
            onClick={() => void forward()}
            disabled={selected.size === 0 || busy}
            className="w-full"
          >
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Forward{selected.size > 0 ? ` (${selected.size})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Info sheet — contact details for direct chats, management for groups.
// ---------------------------------------------------------------------------

interface InfoSheetProps {
  chat: ChatOverview;
  members: ChatMember[];
  messages: ChatMessage[];
  myId: string;
  online: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLeftOrDeleted: () => void;
}

export function InfoSheet({
  chat,
  members,
  messages,
  myId,
  online,
  open,
  onOpenChange,
  onLeftOrDeleted,
}: InfoSheetProps) {
  const queryClient = useQueryClient();
  const isGroup = chat.chat_type === "group";
  const me = members.find((m) => m.user_id === myId);
  const isAdmin = me?.role === "admin";
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [memberSearch, setMemberSearch] = useState("");
  const [confirm, setConfirm] = useState<"leave" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);

  const sharedAttachments = messages.flatMap((message) => message.attachments);
  const sharedLinks = Array.from(
    new Set(messages.flatMap((message) => message.content.match(/https?:\/\/[^\s<]+/g) ?? [])),
  );

  async function shareProfile() {
    const person = members.find((member) => member.user_id !== myId)?.profile;
    if (!person) return;
    const url = `${window.location.origin}/chat?username=${encodeURIComponent(person.username)}`;
    const text = `Chat with ${person.display_name} on Ping: ${url}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: person.display_name, text, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Profile link copied");
    } catch (error) {
      toast.error("Could not share profile", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    }
  }

  async function openAttachment(path: string) {
    const url = await getSignedUrl("chat-media", path);
    if (!url) {
      toast.error("Could not open this file");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const { data: searchResults } = useQuery({
    queryKey: ["add-member-search", memberSearch, chat.chat_id],
    enabled: isGroup && memberSearch.trim().length >= 2,
    queryFn: async () => {
      const clean = memberSearch.replace(/[%_,]/g, " ").trim();
      const memberIds = members.map((m) => m.user_id);
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, bio, last_seen")
        .or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`)
        .not("id", "in", `(${memberIds.join(",")})`)
        .limit(10);
      if (error) throw error;
      return data as Profile[];
    },
  });

  async function invalidateAll() {
    await queryClient.invalidateQueries({ queryKey: ["members", chat.chat_id] });
    await queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
  }

  async function saveGroupName() {
    const name = (nameDraft ?? "").trim();
    setNameDraft(null);
    if (!name || name === chat.name) return;
    const { error } = await supabase.from("chats").update({ name }).eq("id", chat.chat_id);
    if (error) toast.error("Could not rename group");
    else await invalidateAll();
  }

  async function changeGroupAvatar(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const path = await uploadGroupAvatar(chat.chat_id, file);
      const { error } = await supabase
        .from("chats")
        .update({ avatar_url: path })
        .eq("id", chat.chat_id);
      if (error) throw error;
      await invalidateAll();
      toast.success("Group photo updated");
    } catch (e) {
      toast.error("Could not update photo", {
        description: e instanceof Error ? e.message : "Please try again.",
      });
    }
  }

  async function addMember(userId: string) {
    const { error } = await supabase
      .from("chat_members")
      .insert({ chat_id: chat.chat_id, user_id: userId, role: "member" });
    if (error) toast.error("Could not add member");
    else {
      setMemberSearch("");
      await invalidateAll();
    }
  }

  async function removeMember(userId: string) {
    const { error } = await supabase
      .from("chat_members")
      .delete()
      .eq("chat_id", chat.chat_id)
      .eq("user_id", userId);
    if (error) toast.error("Could not remove member");
    else await invalidateAll();
  }

  async function toggleAdmin(member: ChatMember) {
    const role = member.role === "admin" ? "member" : "admin";
    const { error } = await supabase
      .from("chat_members")
      .update({ role })
      .eq("chat_id", chat.chat_id)
      .eq("user_id", member.user_id);
    if (error) toast.error("Could not update role");
    else await invalidateAll();
  }

  async function leaveOrDelete() {
    setBusy(true);
    try {
      if (confirm === "delete") {
        const { error } = await supabase.from("chats").delete().eq("id", chat.chat_id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("chat_members")
          .delete()
          .eq("chat_id", chat.chat_id)
          .eq("user_id", myId);
        if (error) throw error;
      }
      setConfirm(null);
      onOpenChange(false);
      onLeftOrDeleted();
    } catch (e) {
      toast.error("Something went wrong", {
        description: e instanceof Error ? e.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  const title = isGroup ? (chat.name ?? "Group chat") : (chat.other_display_name ?? "Unknown");

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto overscroll-contain p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] chat-scrollbar sm:max-w-md sm:p-6">
          <SheetHeader>
            <SheetTitle>{isGroup ? "Group info" : "Contact info"}</SheetTitle>
          </SheetHeader>

          <div className="mt-6 flex flex-col items-center gap-3 text-center">
            <div className="relative">
              <UserAvatar
                bucket={isGroup ? "chat-media" : "avatars"}
                path={isGroup ? chat.avatar_url : chat.other_avatar_url}
                name={title}
                online={!isGroup && online}
                className="h-28 w-28"
                fallbackClassName="text-3xl"
              />
              {isGroup && isAdmin ? (
                <label className="absolute right-0 bottom-0 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform hover:scale-105">
                  <Camera className="h-4 w-4" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void changeGroupAvatar(e.target.files?.[0])}
                  />
                </label>
              ) : null}
            </div>

            {isGroup && isAdmin ? (
              nameDraft !== null ? (
                <div className="flex items-center gap-2">
                  <Input
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    maxLength={60}
                    className="h-8 w-48"
                  />
                  <Button size="icon" className="h-8 w-8" onClick={() => void saveGroupName()}>
                    <Check className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setNameDraft(chat.name ?? "")}
                  className="text-lg font-semibold hover:underline"
                >
                  {title}
                </button>
              )
            ) : (
              <p className="text-lg font-semibold">{title}</p>
            )}

            {isGroup ? (
              <p className="text-sm text-muted-foreground">
                {members.length} member{members.length === 1 ? "" : "s"}
              </p>
            ) : (
              <div className="text-sm text-muted-foreground">
                <p>@{chat.other_display_name}</p>
                <p className="mt-1 text-primary">
                  {online
                    ? "online"
                    : chat.other_last_seen
                      ? formatLastSeen(chat.other_last_seen)
                      : ""}
                </p>
              </div>
            )}
          </div>

          <Separator className="my-6" />

          {isGroup ? (
            <div>
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold">Members</p>
              </div>
              {isAdmin ? (
                <div className="mb-3">
                  <div className="relative">
                    <UserPlus className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Add members…"
                      className="pl-9"
                    />
                  </div>
                  {searchResults && searchResults.length > 0 ? (
                    <div className="mt-1 rounded-lg border bg-popover p-1">
                      {searchResults.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => void addMember(p.id)}
                          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
                        >
                          <UserAvatar
                            path={p.avatar_url}
                            name={p.display_name}
                            className="h-7 w-7"
                          />
                          <span className="truncate">{p.display_name}</span>
                          <span className="truncate text-xs text-muted-foreground">
                            @{p.username}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-col">
                {members.map((m) => (
                  <div key={m.user_id} className="flex items-center gap-3 rounded-lg px-2 py-2">
                    <UserAvatar
                      path={m.profile.avatar_url}
                      name={m.profile.display_name}
                      className="h-9 w-9"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {m.profile.display_name}
                        {m.user_id === myId ? " (you)" : ""}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        @{m.profile.username}
                      </p>
                    </div>
                    {m.role === "admin" ? (
                      <Badge variant="secondary" className="gap-1">
                        <Shield className="h-3 w-3" /> admin
                      </Badge>
                    ) : null}
                    {isAdmin && m.user_id !== myId ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-7 px-2">
                            •••
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => void toggleAdmin(m)}>
                            <Shield className="mr-2 h-4 w-4" />
                            {m.role === "admin" ? "Remove admin" : "Make admin"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => void removeMember(m.user_id)}
                            className="text-destructive focus:text-destructive"
                          >
                            <UserMinus className="mr-2 h-4 w-4" /> Remove from group
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </div>
                ))}
              </div>

              <Separator className="my-4" />
              <div className="flex flex-col gap-2 pb-6">
                <Button
                  variant="outline"
                  className="justify-start gap-2 text-destructive hover:text-destructive"
                  onClick={() => setConfirm("leave")}
                >
                  <LogOut className="h-4 w-4" /> Leave group
                </Button>
                {isAdmin ? (
                  <Button
                    variant="outline"
                    className="justify-start gap-2 text-destructive hover:text-destructive"
                    onClick={() => setConfirm("delete")}
                  >
                    <Trash2 className="h-4 w-4" /> Delete group
                  </Button>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="px-1 pb-6">
              <p className="mb-1 text-sm font-semibold">About</p>
              <p className="text-sm text-muted-foreground">
                {members.find((m) => m.user_id !== myId)?.profile.bio ||
                  "Hey there! I'm using Ping."}
              </p>
              <div className="mt-5 space-y-2">
                <Button
                  variant="outline"
                  className="w-full justify-start gap-2"
                  onClick={() => void shareProfile()}
                >
                  <Share2 className="h-4 w-4" /> Share profile
                </Button>
              </div>
              <Separator className="my-5" />
              <p className="mb-3 text-sm font-semibold">Shared media, files & links</p>
              {sharedAttachments.length === 0 && sharedLinks.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing shared yet.</p>
              ) : (
                <div className="space-y-1">
                  {sharedAttachments.slice(0, 30).map((attachment) => (
                    <button
                      key={attachment.id}
                      type="button"
                      onClick={() => void openAttachment(attachment.file_path)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-accent"
                    >
                      {attachment.mime_type?.startsWith("image/") ? (
                        <Image className="h-4 w-4 shrink-0 text-primary" />
                      ) : (
                        <FileText className="h-4 w-4 shrink-0 text-primary" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{attachment.file_name}</span>
                    </button>
                  ))}
                  {sharedLinks.slice(0, 20).map((url) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm text-primary hover:bg-accent"
                    >
                      <Link2 className="h-4 w-4 shrink-0" />
                      <span className="truncate">{url}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!confirm} onOpenChange={(v) => !v && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "delete" ? "Delete this group?" : "Leave this group?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "All messages will be permanently removed for everyone. This cannot be undone."
                : "You'll stop receiving messages from this group. An admin can add you back."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void leaveOrDelete()}
              disabled={busy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {confirm === "delete" ? "Delete" : "Leave"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// Re-export for convenience in the chat window.
export { typePreview };
