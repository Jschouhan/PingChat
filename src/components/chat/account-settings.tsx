import { useState } from "react";

import { useNavigate } from "@tanstack/react-router";
import { AlertTriangle, KeyRound, Loader2, LogOut, Mail, Pause, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export function AccountSettings({ email }: { email: string | undefined }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState<"password" | "signout" | null>(null);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);

  async function changeAccountState(action: "suspend_account" | "request_account_deletion") {
    const confirmed = window.confirm(
      action === "suspend_account"
        ? "Suspend your account? You can reactivate it by signing in again."
        : "Request permanent deletion? Your account will remain recoverable for 30 days.",
    );
    if (!confirmed) return;
    setLifecycleBusy(true);
    try {
      const { data, error } = await supabase.rpc(action);
      if (error) throw error;
      if (action === "request_account_deletion") {
        const deadline = new Date(data as string).toLocaleDateString();
        toast.success(`Deletion scheduled for ${deadline}`, {
          description: "Sign in again within 30 days to cancel deletion.",
        });
      } else {
        toast.success("Account suspended", {
          description: "Sign in again when you want to reactivate it.",
        });
      }
      await supabase.auth.signOut();
      await navigate({ to: "/auth", replace: true });
    } catch (error) {
      toast.error("Could not update account status", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setLifecycleBusy(false);
    }
  }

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
    <div className="space-y-4">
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
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 text-destructive" />
          <div className="space-y-1">
            <p className="text-sm font-medium">Account controls</p>
            <p className="text-xs text-muted-foreground">
              Suspension is reversible. Permanent deletion starts a 30-day recovery period.
            </p>
          </div>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Button
            variant="outline"
            onClick={() => void changeAccountState("suspend_account")}
            disabled={busy !== null || lifecycleBusy}
          >
            <Pause className="mr-2 h-4 w-4" /> Suspend account
          </Button>
          <Button
            variant="destructive"
            onClick={() => void changeAccountState("request_account_deletion")}
            disabled={busy !== null || lifecycleBusy}
          >
            <Trash2 className="mr-2 h-4 w-4" /> Delete account
          </Button>
        </div>
      </div>
    </div>
  );
}
