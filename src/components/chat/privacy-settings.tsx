import { useEffect, useState } from "react";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { usePrivacyPreferences } from "@/hooks/use-auth";
import { assertCurrentUserId, logDataApiError } from "@/lib/auth-identity";
import type { PrivacyPreferences, ProfilePhotoVisibility } from "@/lib/types";

interface PrivacySettingsProps {
  userId: string;
}

const defaults: Omit<PrivacyPreferences, "user_id"> = {
  online_status_visible: true,
  last_seen_visible: true,
  profile_photo_visibility: "everyone",
  read_receipts_enabled: true,
};

export function PrivacySettings({ userId }: PrivacySettingsProps) {
  const { data, isLoading, error, refetch } = usePrivacyPreferences(userId);
  const [draft, setDraft] = useState<PrivacyPreferences | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setDraft(data);
  }, [data]);

  async function update(patch: Partial<PrivacyPreferences>) {
    setSaving(true);
    try {
      await assertCurrentUserId(userId);
    } catch (error) {
      setSaving(false);
      toast.error("Could not verify the signed-in account", {
        description: error instanceof Error ? error.message : "Refresh the page and try again.",
      });
      return;
    }
    const next = { ...(draft ?? { user_id: userId, ...defaults }), ...patch };
    setDraft(next);
    const { error: saveError, status: saveStatus } = await supabase
      .from("privacy_preferences")
      .upsert({
        user_id: userId,
        online_status_visible: next.online_status_visible,
        last_seen_visible: next.last_seen_visible,
        profile_photo_visibility: next.profile_photo_visibility,
        read_receipts_enabled: next.read_receipts_enabled,
      });
    setSaving(false);
    if (saveError) {
      logDataApiError("Save privacy preferences", saveError, saveStatus);
      setDraft(data ?? null);
      toast.error("Could not save privacy settings", {
        description: "Your settings were not saved. Check your connection and try again.",
      });
      return;
    }
    await refetch();
    toast.success("Privacy settings updated");
  }

  if (error) {
    return (
      <div className="rounded-xl border border-destructive/30 p-4 text-sm text-destructive">
        <p>Privacy settings could not be loaded. Please try again.</p>
        <button type="button" className="mt-2 underline" onClick={() => void refetch()}>
          Retry
        </button>
      </div>
    );
  }
  if (isLoading || !draft) {
    return (
      <div className="flex items-center gap-2 rounded-xl border p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading privacy settings…
      </div>
    );
  }
  return (
    <div className="divide-y rounded-xl border">
      <PrivacySwitch
        id="online-status"
        title="Show online status"
        description="Let contacts see when you are currently online."
        checked={draft.online_status_visible}
        disabled={saving}
        onCheckedChange={(checked) => void update({ online_status_visible: checked })}
      />
      <PrivacySwitch
        id="last-seen"
        title="Show last seen"
        description="Let contacts see when you were last active."
        checked={draft.last_seen_visible}
        disabled={saving}
        onCheckedChange={(checked) => void update({ last_seen_visible: checked })}
      />
      <div className="flex items-center justify-between gap-4 p-4">
        <div>
          <Label htmlFor="profile-photo-visibility" className="text-sm font-medium">
            Profile photo
          </Label>
          <p className="mt-1 text-xs text-muted-foreground">Choose who can see your avatar.</p>
        </div>
        <Select
          value={draft.profile_photo_visibility}
          onValueChange={(value) =>
            void update({ profile_photo_visibility: value as ProfilePhotoVisibility })
          }
          disabled={saving}
        >
          <SelectTrigger id="profile-photo-visibility" className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="everyone">Everyone</SelectItem>
            <SelectItem value="contacts">Contacts</SelectItem>
            <SelectItem value="nobody">Nobody</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <PrivacySwitch
        id="read-receipts"
        title="Read receipts"
        description="Allow read indicators in your conversations."
        checked={draft.read_receipts_enabled}
        disabled={saving}
        onCheckedChange={(checked) => void update({ read_receipts_enabled: checked })}
      />
    </div>
  );
}

interface PrivacySwitchProps {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}

function PrivacySwitch({
  id,
  title,
  description,
  checked,
  disabled,
  onCheckedChange,
}: PrivacySwitchProps) {
  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div>
        <Label htmlFor={id} className="text-sm font-medium">
          {title}
        </Label>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onCheckedChange} />
    </div>
  );
}
