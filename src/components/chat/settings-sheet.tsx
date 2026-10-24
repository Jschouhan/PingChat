import { useEffect, useRef, useState } from "react";

import {
  Bell,
  Check,
  ChevronRight,
  CircleHelp,
  Database,
  KeyRound,
  Languages,
  Lock,
  MessageSquare,
  Moon,
  Palette,
  Share2,
  Sun,
  UserRoundPlus,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import { Switch } from "@/components/ui/switch";
import { ensureNotificationPermission } from "@/lib/notify";
import { supabase } from "@/integrations/supabase/client";
import {
  defaultNotificationPreferences,
  isAuthSessionNotReady,
  isMissingUserPreferencesTable,
  loadNotificationPreferences,
  saveNotificationPreferences,
} from "@/lib/user-preferences";
import { useTheme } from "@/lib/theme";
import { LANGUAGES, useLanguage, type AppLanguage } from "@/lib/language";
import type { Profile } from "@/lib/types";

import { UserAvatar } from "./user-avatar";
import { ThemePickerDialog } from "./theme-picker-dialog";

interface SettingsSheetProps {
  profile: Profile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEditProfile: () => void;
}

interface RowProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick?: () => void;
  trailing?: React.ReactNode;
}

function SettingsRow({ icon, title, subtitle, onClick, trailing }: RowProps) {
  const content = (
    <>
      <span className="text-muted-foreground">{icon}</span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[15px] font-medium">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
      </span>
      {trailing ?? <ChevronRight className="h-4 w-4 text-muted-foreground" />}
    </>
  );
  if (!onClick) {
    return <div className="flex items-center gap-4 rounded-lg px-3 py-3">{content}</div>;
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-4 rounded-lg px-3 py-3 transition-colors hover:bg-accent"
    >
      {content}
    </button>
  );
}

/** WhatsApp-style settings panel. */
export function SettingsSheet({ profile, open, onOpenChange, onEditProfile }: SettingsSheetProps) {
  const { theme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const [sounds, setSounds] = useState(() => localStorage.getItem("ping:sounds") !== "off");
  const [savingSounds, setSavingSounds] = useState(false);
  const [enterToSend, setEnterToSend] = useState(
    () => localStorage.getItem("ping:enter-to-send") !== "off",
  );
  const [languageOpen, setLanguageOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const loadInFlight = useRef(false);
  const permanentLoadFailure = useRef(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (loadInFlight.current || permanentLoadFailure.current) return;
      loadInFlight.current = true;
      try {
        const preferences = await loadNotificationPreferences(profile.id);
        if (!active) return;
        setSounds(preferences.sounds_enabled);
        localStorage.setItem("ping:sounds", preferences.sounds_enabled ? "on" : "off");
      } catch (error) {
        if (!active) return;
        if (isAuthSessionNotReady(error)) return;
        setSounds(defaultNotificationPreferences.sounds_enabled);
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
        setSounds(defaultNotificationPreferences.sounds_enabled);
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
  }, [profile.id]);

  async function updateSounds(enabled: boolean) {
    const previous = sounds;
    setSounds(enabled);
    setSavingSounds(true);
    if (enabled) await ensureNotificationPermission();
    try {
      await saveNotificationPreferences(profile.id, {
        sounds_enabled: enabled,
      });
    } catch (error) {
      setSounds(previous);
      toast.error("Could not save sound preference", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
      setSavingSounds(false);
      return;
    }
    setSavingSounds(false);
    localStorage.setItem("ping:sounds", enabled ? "on" : "off");
    toast.success("Notification preference saved");
  }

  function inviteLink() {
    return `${window.location.origin}/chat?invite=${profile.id}`;
  }

  /** Native share sheet when available, clipboard as the fallback. */
  async function shareInvite() {
    const url = inviteLink();
    const text = `Chat with me on Ping: ${url}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Join me on Ping", text, url });
        return;
      } catch (err) {
        if ((err as { name?: string }).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Invite link copied", {
        description: "Sharing isn't supported here, so paste it anywhere.",
      });
    } catch {
      toast.error("Could not share the link");
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t("settings")}</SheetTitle>
          <SheetDescription>{t("settingsDescription")}</SheetDescription>
        </SheetHeader>

        <div className="mt-4 px-2">
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onEditProfile();
            }}
            className="flex w-full items-center gap-4 rounded-xl px-3 py-3 transition-colors hover:bg-accent"
          >
            <UserAvatar
              path={profile.avatar_url}
              name={profile.display_name}
              className="h-14 w-14"
            />
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-base font-semibold">{profile.display_name}</span>
              <span className="block truncate text-sm text-muted-foreground">
                {profile.bio || `@${profile.username}`}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>

          <div className="mt-3 space-y-0.5">
            <SettingsRow
              icon={<KeyRound className="h-5 w-5" />}
              title={t("account")}
              subtitle={profile.phone ?? "Add your phone number"}
              onClick={() => {
                onOpenChange(false);
                onEditProfile();
              }}
            />
            <SettingsRow
              icon={<Lock className="h-5 w-5" />}
              title={t("privacy")}
              subtitle="Only people you chat with can see your messages"
              onClick={() =>
                toast("Your chats are private", {
                  description:
                    "Messages and media are only readable by members of the conversation.",
                })
              }
            />
            <SettingsRow
              icon={<Palette className="h-5 w-5" />}
              title={t("appearance")}
              subtitle={theme === "dark" ? t("darkTheme") : t("lightTheme")}
              onClick={() => setThemeOpen(true)}
              trailing={
                theme === "dark" ? (
                  <Sun className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Moon className="h-4 w-4 text-muted-foreground" />
                )
              }
            />
            <SettingsRow
              icon={<Bell className="h-5 w-5" />}
              title={t("notifications")}
              subtitle="Message and group tones"
              trailing={
                <Switch
                  checked={sounds}
                  aria-label="Message sounds"
                  disabled={savingSounds}
                  onCheckedChange={(v) => void updateSounds(v)}
                />
              }
            />
            <SettingsRow
              icon={<MessageSquare className="h-5 w-5" />}
              title="Chats"
              subtitle="Enter key sends the message"
              trailing={
                <Switch
                  checked={enterToSend}
                  aria-label="Enter to send"
                  onCheckedChange={(v) => {
                    setEnterToSend(v);
                    localStorage.setItem("ping:enter-to-send", v ? "on" : "off");
                  }}
                />
              }
            />
            <SettingsRow
              icon={<Database className="h-5 w-5" />}
              title="Storage and data"
              subtitle="Media is stored securely in the cloud"
              onClick={() =>
                toast("Storage", {
                  description:
                    "Photos, videos and voice notes are uploaded to private cloud storage.",
                })
              }
            />
            <SettingsRow
              icon={<Languages className="h-5 w-5" />}
              title={t("appLanguage")}
              subtitle={language}
              onClick={() => setLanguageOpen(true)}
            />
            <SettingsRow
              icon={<CircleHelp className="h-5 w-5" />}
              title={t("helpFeedback")}
              subtitle="Help centre, contact us, privacy policy"
              onClick={() =>
                toast("Need a hand?", {
                  description: "Reach out from the profile dialog anytime.",
                })
              }
            />
            <SettingsRow
              icon={<UserRoundPlus className="h-5 w-5" />}
              title={t("inviteFriend")}
              subtitle="Share your personal invite link"
              onClick={() => void shareInvite()}
              trailing={<Share2 className="h-4 w-4 text-muted-foreground" />}
            />
          </div>

          <div className="px-3 py-6">
            <Button
              variant="outline"
              className="w-full"
              onClick={() =>
                window.open(
                  `whatsapp://send?text=${encodeURIComponent(
                    `Chat with me on Ping: ${inviteLink()}`,
                  )}`,
                  "_blank",
                )
              }
            >
              Invite via WhatsApp
            </Button>
            <Button variant="secondary" className="mt-2 w-full" onClick={() => void shareInvite()}>
              <Share2 className="mr-2 h-4 w-4" />
              More sharing options
            </Button>
          </div>
        </div>
      </SheetContent>

      <Dialog open={languageOpen} onOpenChange={setLanguageOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("appLanguage")}</DialogTitle>
          </DialogHeader>
          <div className="max-h-80 space-y-0.5 overflow-y-auto">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  setLanguage(lang.code as AppLanguage);
                  setLanguageOpen(false);
                  toast.success(`${t("languageSet")}: ${lang.english}`);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-accent"
              >
                <span>
                  <span className="block text-sm">{lang.native}</span>
                  <span className="block text-xs text-muted-foreground">{lang.english}</span>
                </span>
                {language === lang.code ? <Check className="h-4 w-4 text-primary" /> : null}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <ThemePickerDialog open={themeOpen} onOpenChange={setThemeOpen} />
    </Sheet>
  );
}
