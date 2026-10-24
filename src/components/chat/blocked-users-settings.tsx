import { useState } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Loader2, UserRoundX } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { UserAvatar } from "@/components/chat/user-avatar";

interface BlockedUser {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export function BlockedUsersSettings({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const {
    data: blockedUsers = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["blocked-users", userId],
    queryFn: async (): Promise<BlockedUser[]> => {
      const { data, error: listError } = await supabase
        .from("blocked_users")
        .select("blocked_id")
        .eq("blocker_id", userId);
      if (listError) throw listError;
      const users = await Promise.all(
        (data ?? []).map(async ({ blocked_id }) => {
          const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("id, username, display_name, avatar_url")
            .eq("id", blocked_id)
            .maybeSingle();
          if (profileError) throw profileError;
          return profile;
        }),
      );
      return users.filter((profile): profile is BlockedUser => profile !== null);
    },
  });

  async function blockUser() {
    const value = username.trim().toLowerCase();
    if (!/^[a-z0-9_-]{3,30}$/.test(value)) {
      toast.error("Enter a valid username");
      return;
    }
    setBusy(true);
    try {
      const { data: profile, error: lookupError } = await supabase
        .from("profiles")
        .select("id, username")
        .eq("username", value)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (!profile) {
        toast.error("No user found with that username");
        return;
      }
      if (profile.id === userId) {
        toast.error("You cannot block yourself");
        return;
      }
      const { error: blockError } = await supabase.from("blocked_users").insert({
        blocker_id: userId,
        blocked_id: profile.id,
      });
      if (blockError) {
        if (blockError.code === "23505") toast.error("That user is already blocked");
        else throw blockError;
        return;
      }
      setUsername("");
      await queryClient.invalidateQueries({ queryKey: ["blocked-users", userId] });
      toast.success(`@${profile.username} blocked`);
    } catch (blockError) {
      toast.error("Could not block user", {
        description: blockError instanceof Error ? blockError.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function unblockUser(blockedId: string) {
    setBusy(true);
    const { error: unblockError } = await supabase
      .from("blocked_users")
      .delete()
      .eq("blocker_id", userId)
      .eq("blocked_id", blockedId);
    setBusy(false);
    if (unblockError) {
      toast.error("Could not unblock user", { description: unblockError.message });
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["blocked-users", userId] });
    toast.success("User unblocked");
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="Username to block"
          aria-label="Username to block"
          disabled={busy}
          onKeyDown={(event) => {
            if (event.key === "Enter") void blockUser();
          }}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => void blockUser()}
          disabled={busy || !username.trim()}
        >
          <Ban className="mr-2 h-4 w-4" />
          Block
        </Button>
      </div>
      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading blocked users…
        </div>
      ) : null}
      {error ? (
        <p className="rounded-xl border border-destructive/30 p-3 text-sm text-destructive">
          Could not load blocked users. Please try again.
        </p>
      ) : null}
      {!isLoading && !error && blockedUsers.length === 0 ? (
        <p className="rounded-xl border p-3 text-sm text-muted-foreground">
          You have not blocked anyone.
        </p>
      ) : null}
      <div className="space-y-2">
        {blockedUsers.map((blocked) => (
          <div key={blocked.id} className="flex items-center gap-3 rounded-xl border p-3">
            <UserAvatar path={blocked.avatar_url} name={blocked.display_name} className="h-9 w-9" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{blocked.display_name}</p>
              <p className="truncate text-xs text-muted-foreground">@{blocked.username}</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void unblockUser(blocked.id)}
              disabled={busy}
            >
              <UserRoundX className="mr-1 h-4 w-4" />
              Unblock
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
