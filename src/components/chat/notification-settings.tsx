import { useEffect, useRef, useState } from "react";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { ensureNotificationPermission } from "@/lib/notify";
import {
  defaultNotificationPreferences,
  isAuthSessionNotReady,
  isMissingUserPreferencesTable,
  loadNotificationPreferences,
  saveNotificationPreferences,
} from "@/lib/user-preferences";

interface NotificationSettingsProps {
  userId: string;
}

export function NotificationSettings({ userId }: NotificationSettingsProps) {
  const [sounds, setSounds] = useState(true);
  const [desktopNotifications, setDesktopNotifications] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const loadInFlight = useRef(false);
  const permanentLoadFailure = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const load = async () => {
      if (loadInFlight.current || permanentLoadFailure.current) return;
      loadInFlight.current = true;
      try {
        const preferences = await loadNotificationPreferences(userId);
        if (!active) return;
        setSounds(preferences.sounds_enabled);
        setDesktopNotifications(preferences.desktop_notifications_enabled);
        setLoading(false);
      } catch (error) {
        if (!active) return;
        if (isAuthSessionNotReady(error)) return;
        setSounds(defaultNotificationPreferences.sounds_enabled);
        setDesktopNotifications(defaultNotificationPreferences.desktop_notifications_enabled);
        setLoading(false);
        if (isMissingUserPreferencesTable(error)) {
          permanentLoadFailure.current = true;
          toast.error("Notification settings need a database update", {
            id: "notification-settings-schema",
            description: "Apply the latest Supabase migrations, then refresh PingChat.",
          });
          return;
        }
        toast.error("Could not load notification settings", {
          id: "notification-settings-load",
          description: error instanceof Error ? error.message : "Please try again.",
        });
      } finally {
        loadInFlight.current = false;
      }
    };
    void load();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        permanentLoadFailure.current = false;
        setLoading(false);
        setSounds(defaultNotificationPreferences.sounds_enabled);
        setDesktopNotifications(defaultNotificationPreferences.desktop_notifications_enabled);
        return;
      }
      if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        if (event === "SIGNED_IN") permanentLoadFailure.current = false;
        void load();
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [userId]);

  async function update(patch: {
    sounds_enabled?: boolean;
    desktop_notifications_enabled?: boolean;
  }) {
    const nextSounds = patch.sounds_enabled ?? sounds;
    const nextDesktop = patch.desktop_notifications_enabled ?? desktopNotifications;
    setSounds(nextSounds);
    setDesktopNotifications(nextDesktop);
    setSaving(true);
    if (patch.desktop_notifications_enabled) {
      const granted = await ensureNotificationPermission();
      if (!granted) {
        setDesktopNotifications(false);
        setSaving(false);
        return;
      }
    }
    try {
      await saveNotificationPreferences(userId, {
        sounds_enabled: nextSounds,
        desktop_notifications_enabled: nextDesktop,
      });
    } catch (error) {
      toast.error("Could not save notification settings", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
      setSounds(sounds);
      setDesktopNotifications(desktopNotifications);
      setSaving(false);
      return;
    }
    setSaving(false);
    toast.success("Notification settings saved");
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading notification settings…
      </div>
    );
  }

  return (
    <div className="divide-y rounded-xl border">
      <PreferenceSwitch
        title="Message sounds"
        description="Play sounds for incoming messages and calls."
        checked={sounds}
        disabled={saving}
        onCheckedChange={(checked) => void update({ sounds_enabled: checked })}
      />
      <PreferenceSwitch
        title="Desktop notifications"
        description="Show browser notifications when PingChat is in the background."
        checked={desktopNotifications}
        disabled={saving}
        onCheckedChange={(checked) => void update({ desktop_notifications_enabled: checked })}
      />
    </div>
  );
}

function PreferenceSwitch({
  title,
  description,
  checked,
  disabled,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        aria-label={title}
      />
    </div>
  );
}
