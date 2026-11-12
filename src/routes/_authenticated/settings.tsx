import { useCallback, useMemo, useState } from "react";

import { createFileRoute } from "@tanstack/react-router";
import {
  Accessibility,
  Bell,
  Check,
  ChevronRight,
  CircleHelp,
  Code2,
  Database,
  ExternalLink,
  FileText,
  Languages,
  Mail,
  Palette,
  Search,
  Shield,
  Sparkles,
  UserRound,
} from "lucide-react";

import { AppShell } from "@/components/chat/app-shell";
import { AccountSettings } from "@/components/chat/account-settings";
import { AppearanceSettings } from "@/components/chat/appearance-settings";
import { AccessibilitySettings } from "@/components/chat/accessibility-settings";
import { BlockedUsersSettings } from "@/components/chat/blocked-users-settings";
import { NotificationSettings } from "@/components/chat/notification-settings";
import { ProfileDialog } from "@/components/chat/profile-dialog";
import { PrivacySettings } from "@/components/chat/privacy-settings";
import { TranslationLanguagePicker } from "@/components/chat/translation-language-picker";
import { UserAvatar } from "@/components/chat/user-avatar";
import { Input } from "@/components/ui/input";
import { useAuthUser, useProfile } from "@/hooks/use-auth";
import { useTranslationPreference } from "@/lib/translation-preference";
import { LANGUAGES, useLanguage, type AppLanguage } from "@/lib/language";
import type { Profile } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Ping" },
      { name: "description", content: "Manage your Ping profile and preferences." },
    ],
  }),
  component: SettingsPage,
});

const sections = [
  { id: "account", title: "Account", detail: "Email, password, and sign-in", icon: UserRound },
  {
    id: "profile",
    title: "Profile",
    detail: "Your name, photo, and personal details",
    icon: UserRound,
  },
  { id: "appearance", title: "Appearance", detail: "Theme and chat presentation", icon: Palette },
  {
    id: "privacy",
    title: "Privacy & Security",
    detail: "Your account and conversation privacy",
    icon: Shield,
  },
  {
    id: "blocked",
    title: "Blocked Users",
    detail: "Manage people you have blocked",
    icon: Shield,
  },
  { id: "notifications", title: "Notifications", detail: "Message alerts and sounds", icon: Bell },
  {
    id: "language",
    title: "Language & Translation",
    detail: "App language and Ping Translate",
    icon: Languages,
  },
  { id: "storage", title: "Storage", detail: "Media and data controls", icon: Database },
  {
    id: "accessibility",
    title: "Accessibility",
    detail: "Tools for comfortable communication",
    icon: Accessibility,
  },
  {
    id: "about",
    title: "About PingChat",
    detail: "App information, acknowledgements, and feedback",
    icon: CircleHelp,
  },
];
const sectionMessageKeys = {
  account: "account",
  profile: "profile",
  appearance: "appearance",
  privacy: "privacySecurity",
  notifications: "notifications",
  language: "languageTranslation",
  storage: "storage",
  accessibility: "accessibility",
  about: "about",
} as const;

function SettingsPage() {
  const { user } = useAuthUser();
  const { data: profile } = useProfile(user?.id);
  const [editProfile, setEditProfile] = useState(false);
  const [search, setSearch] = useState("");
  const { language, setLanguage, t } = useLanguage();
  const { targetLanguage, setTargetLanguage } = useTranslationPreference();
  const titleFor = useCallback(
    (id: string, fallback: string) => {
      const key = sectionMessageKeys[id as keyof typeof sectionMessageKeys];
      return key ? t(key) : fallback;
    },
    [t],
  );
  const filtered = useMemo(
    () =>
      sections.filter((s) =>
        `${titleFor(s.id, s.title)} ${s.detail}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [search, titleFor],
  );

  if (!profile)
    return (
      <AppShell active="settings">
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
          Loading settings…
        </div>
      </AppShell>
    );
  return (
    <AppShell active="settings">
      <div className="flex h-full min-h-0 flex-col bg-background">
        <header className="border-b bg-card px-5 py-5 md:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            {t("yourPingSpace")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t("settings")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("settingsIntro")}</p>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-8">
          <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
            <nav
              className="flex gap-1 overflow-x-auto rounded-xl border bg-card p-2 lg:hidden"
              aria-label="Settings sections"
            >
              {filtered.map(({ id, title }) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className="shrink-0 rounded-lg px-3 py-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  {titleFor(id, title)}
                </a>
              ))}
            </nav>
            <nav
              className="hidden h-fit rounded-2xl border bg-card p-2 lg:sticky lg:top-0 lg:block"
              aria-label="Settings sections"
            >
              {sections.map(({ id, title, icon: Icon }) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <Icon className="h-4 w-4" />
                  {titleFor(id, title)}
                </a>
              ))}
            </nav>
            <main className="min-w-0 space-y-5">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("searchSettings")}
                  aria-label={t("searchSettings")}
                  className="h-11 rounded-xl bg-card pl-10"
                />
              </div>
              {filtered.length === 0 ? (
                <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
                  No settings match “{search}”.
                </p>
              ) : (
                filtered.map(({ id, title, detail, icon: Icon }) => (
                  <section
                    id={id}
                    key={id}
                    className="scroll-mt-6 rounded-2xl border bg-card p-4 sm:p-5"
                  >
                    <div className="mb-4 flex items-center gap-3">
                      <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 className="font-semibold">{titleFor(id, title)}</h2>
                        <p className="text-sm text-muted-foreground">{detail}</p>
                      </div>
                    </div>
                    {id === "profile" ? (
                      <button
                        onClick={() => setEditProfile(true)}
                        className="flex w-full items-center gap-4 rounded-xl border p-3 text-left hover:bg-accent"
                      >
                        <UserAvatar
                          path={profile.avatar_url}
                          name={profile.display_name}
                          className="h-12 w-12"
                        />
                        <span className="min-w-0 flex-1">
                          <b className="block truncate">{profile.display_name}</b>
                          <span className="text-sm text-muted-foreground">@{profile.username}</span>
                        </span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    ) : null}
                    {id === "account" ? <AccountSettings email={user?.email} /> : null}
                    {id === "appearance" ? <AppearanceSettings /> : null}
                    {id === "privacy" ? <PrivacySettings userId={profile.id} /> : null}
                    {id === "blocked" ? <BlockedUsersSettings userId={profile.id} /> : null}
                    {id === "notifications" ? <NotificationSettings userId={profile.id} /> : null}
                    {id === "language" ? (
                      <div className="space-y-5">
                        <div>
                          <p className="mb-2 text-sm font-medium">{t("appLanguage")}</p>
                          <div
                            role="radiogroup"
                            aria-label={t("appLanguage")}
                            className="grid max-h-80 gap-1 overflow-y-auto rounded-xl border p-2 sm:grid-cols-2"
                          >
                            {LANGUAGES.map((item) => (
                              <button
                                key={item.code}
                                type="button"
                                role="radio"
                                aria-checked={language === item.code}
                                onClick={() => setLanguage(item.code as AppLanguage)}
                                className="flex items-center justify-between rounded-lg border border-transparent px-3 py-2 text-left hover:border-border hover:bg-accent aria-checked:border-primary/40 aria-checked:bg-primary/5"
                              >
                                <span>
                                  <span className="block text-sm">{item.native}</span>
                                  <span className="block text-xs text-muted-foreground">
                                    {item.english}
                                  </span>
                                </span>
                                {language === item.code ? (
                                  <Check className="h-4 w-4 text-primary" />
                                ) : null}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <p className="mb-2 text-sm font-medium">
                            Preferred message translation language
                          </p>
                          <TranslationLanguagePicker
                            value={targetLanguage}
                            onChange={setTargetLanguage}
                          />
                          <p className="mt-2 text-xs text-muted-foreground">
                            Self-hosted translation currently supports English, Hindi, Bengali, and
                            Urdu models. Other languages remain available for the app interface but
                            are not offered for message translation.
                          </p>
                        </div>
                      </div>
                    ) : null}
                    {id === "storage" ? (
                      <InfoRow
                        icon={<Database />}
                        title="Cloud media"
                        text="Photos, videos, and voice notes are stored in your Ping chat storage."
                      />
                    ) : null}
                    {id === "accessibility" ? <AccessibilitySettings /> : null}
                    {id === "about" ? <AboutSettings /> : null}
                  </section>
                ))
              )}
            </main>
          </div>
        </div>
      </div>
      <ProfileDialog
        profile={profile as Profile}
        open={editProfile}
        onOpenChange={setEditProfile}
      />
    </AppShell>
  );
}

function InfoRow({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border p-3">
      <span className="mt-0.5 text-muted-foreground [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}

function AboutSettings() {
  const version = import.meta.env["VITE_APP_VERSION"];
  const build = import.meta.env["VITE_BUILD_ID"];
  const releaseNotesUrl = import.meta.env["VITE_RELEASE_NOTES_URL"];
  const privacyUrl = import.meta.env["VITE_PRIVACY_POLICY_URL"];
  const termsUrl = import.meta.env["VITE_TERMS_URL"];
  const contactEmail = import.meta.env["VITE_CONTACT_EMAIL"];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <InfoRow icon={<Sparkles />} title="App version" text={version || "Not configured"} />
        <InfoRow icon={<Code2 />} title="Build" text={build || "Not configured"} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <AboutLink icon={<FileText />} label="Release notes" href={releaseNotesUrl} />
        <AboutLink icon={<Shield />} label="Privacy Policy" href={privacyUrl} />
        <AboutLink icon={<FileText />} label="Terms of Service" href={termsUrl} />
        <AboutLink
          icon={<Mail />}
          label="Contact / feedback"
          href={contactEmail ? `mailto:${contactEmail}` : undefined}
        />
      </div>
      <div className="rounded-xl border p-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Code2 className="h-4 w-4 text-primary" />
          Open-source acknowledgements
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          PingChat is built with React, TypeScript, TanStack, Supabase, Radix UI, Lucide, Tailwind
          CSS, and Vite.
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        Version, release notes, legal URLs, and contact details are deployment configuration and are
        not available in this build.
      </p>
    </div>
  );
}

function AboutLink({
  icon,
  label,
  href,
}: {
  icon: React.ReactNode;
  label: string;
  href: string | undefined;
}) {
  const className =
    "flex items-center gap-3 rounded-xl border p-3 text-sm transition-colors hover:bg-accent";
  if (!href) {
    return (
      <div className={`${className} cursor-not-allowed opacity-60`} aria-disabled="true">
        <span className="text-muted-foreground [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
        <span className="min-w-0 flex-1">{label}</span>
        <span className="text-xs text-muted-foreground">Not configured</span>
      </div>
    );
  }
  return (
    <a
      className={className}
      href={href}
      target={href.startsWith("http") ? "_blank" : undefined}
      rel={href.startsWith("http") ? "noreferrer" : undefined}
    >
      <span className="text-muted-foreground [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      <span className="min-w-0 flex-1">{label}</span>
      <ExternalLink className="h-4 w-4 text-muted-foreground" />
    </a>
  );
}
