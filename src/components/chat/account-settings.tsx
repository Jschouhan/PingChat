import { useState } from "react";

import { useNavigate } from "@tanstack/react-router";
import { KeyRound, Loader2, LogOut, Mail } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export function AccountSettings({ email }: { email: string | undefined }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState<"password" | "signout" | null>(null);

  async function sendPasswordReset() {
    setBusy("password");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email ?? "", {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success("Password reset email sent");
    } catch (error) {
      toast.error("Could not send password reset email", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function signOut() {
    setBusy("signout");
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error("Could not sign out", { description: error.message });
      setBusy(null);
      return;
    }
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-xl border p-3">
        <Mail className="h-4 w-4 text-muted-foreground" />
        <div className="min-w-0">
          <p className="text-sm font-medium">Signed-in email</p>
          <p className="truncate text-sm text-muted-foreground">{email || "Unavailable"}</p>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          variant="outline"
          onClick={() => void sendPasswordReset()}
          disabled={busy !== null || !email}
        >
          {busy === "password" ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <KeyRound className="mr-2 h-4 w-4" />
          )}
          Reset password
        </Button>
        <Button variant="destructive" onClick={() => void signOut()} disabled={busy !== null}>
          {busy === "signout" ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <LogOut className="mr-2 h-4 w-4" />
          )}
          Sign out
        </Button>
      </div>
    </div>
  );
}
