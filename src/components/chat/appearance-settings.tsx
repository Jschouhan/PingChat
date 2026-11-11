import { useEffect, useState, type CSSProperties } from "react";

import { Check, Laptop, Moon, RotateCcw, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useTheme, type AccentColor, type ChatBackground, type ThemeMode } from "@/lib/theme";

const themes: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Laptop },
];
const wallpapers: Array<{ value: ChatBackground; label: string }> = [
  { value: "default", label: "Classic" },
  { value: "linen", label: "Linen" },
  { value: "sage", label: "Sage" },
  { value: "dusk", label: "Dusk" },
  { value: "custom", label: "Custom" },
];
const accents: Array<{ value: AccentColor; label: string }> = [
  { value: "green", label: "Emerald" },
  { value: "blue", label: "Ocean" },
  { value: "purple", label: "Violet" },
  { value: "orange", label: "Sunset" },
  { value: "pink", label: "Rose" },
];

export function AppearanceSettings() {
  const current = useTheme();
  const [draft, setDraft] = useState(() => ({
    themeMode: current.themeMode,
    messageStyle: current.messageStyle,
    roundedBubbles: current.roundedBubbles,
    chatBackground: current.chatBackground,
    customChatColor: current.customChatColor,
    accent: current.accent,
  }));
  const [saved, setSaved] = useState(true);
  useEffect(() => {
    if (saved)
      setDraft({
        themeMode: current.themeMode,
        messageStyle: current.messageStyle,
        roundedBubbles: current.roundedBubbles,
        chatBackground: current.chatBackground,
        customChatColor: current.customChatColor,
        accent: current.accent,
      });
  }, [
    current.themeMode,
    current.messageStyle,
    current.roundedBubbles,
    current.chatBackground,
    current.customChatColor,
    current.accent,
    saved,
  ]);
  const update = <K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) => {
    setSaved(false);
    setDraft((old) => ({ ...old, [key]: value }));
  };
  const reset = () => {
    setDraft({
      themeMode: current.themeMode,
      messageStyle: current.messageStyle,
      roundedBubbles: current.roundedBubbles,
      chatBackground: current.chatBackground,
      customChatColor: current.customChatColor,
      accent: current.accent,
    });
    setSaved(true);
  };
  const apply = () => {
    current.setThemeMode(draft.themeMode);
    current.setMessageStyle(draft.messageStyle);
    current.setRoundedBubbles(draft.roundedBubbles);
    current.setChatBackground(draft.chatBackground);
    current.setCustomChatColor(draft.customChatColor);
    current.setAccent(draft.accent);
    setSaved(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-3 text-sm font-medium">Choose a theme</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {themes.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => update("themeMode", value)}
              aria-pressed={draft.themeMode === value}
              className="theme-choice rounded-xl border p-3 text-left transition hover:border-primary/50 aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary/20"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Icon className="h-4 w-4" />
                  {label}
                </span>
                {draft.themeMode === value ? <Check className="h-4 w-4 text-primary" /> : null}
              </div>
              <div
                className="theme-choice-preview rounded-lg border p-2"
                data-theme-preview={value}
              >
                <div className="preview-accent mb-2 h-2 w-1/3 rounded-full" />
                <div className="flex flex-col gap-1.5">
                  <span className="h-5 w-3/4 rounded-lg bg-muted" />
                  <span className="ml-auto h-5 w-2/3 rounded-lg bg-primary/25" />
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.85fr)]">
        <div className="space-y-5">
          <div>
            <h3 className="mb-3 text-sm font-medium">Message spacing</h3>
            <div className="grid grid-cols-2 gap-2">
              {(["comfortable", "compact"] as const).map((style) => (
                <Button
                  key={style}
                  type="button"
                  variant={draft.messageStyle === style ? "default" : "outline"}
                  onClick={() => update("messageStyle", style)}
                  className="capitalize"
                >
                  {style}
                </Button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-xl border p-3">
            <span>
              <span className="block text-sm font-medium">Rounded message bubbles</span>
              <span className="text-xs text-muted-foreground">
                Use softer corners in conversations
              </span>
            </span>
            <Switch
              checked={draft.roundedBubbles}
              onCheckedChange={(value) => update("roundedBubbles", value)}
              aria-label="Rounded message bubbles"
            />
          </label>
          <div>
            <h3 className="mb-3 text-sm font-medium">Chat background</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {wallpapers.map(({ value, label }) => (
                <Button
                  key={value}
                  type="button"
                  variant={draft.chatBackground === value ? "default" : "outline"}
                  onClick={() => update("chatBackground", value)}
                >
                  {label}
                </Button>
              ))}
            </div>
            {draft.chatBackground === "custom" ? (
              <label className="mt-3 flex items-center justify-between rounded-xl border px-3 py-2 text-sm">
                Custom background
                <input
                  type="color"
                  value={draft.customChatColor}
                  onChange={(event) => update("customChatColor", event.target.value)}
                  className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent"
                  aria-label="Custom chat background color"
                />
              </label>
            ) : null}
          </div>
          <div>
            <h3 className="mb-3 text-sm font-medium">Accent color</h3>
            <div className="flex flex-wrap gap-2">
              {accents.map(({ value, label }) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={draft.accent === value ? "default" : "outline"}
                  onClick={() => update("accent", value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Live preview</h3>
            <span className="text-xs text-muted-foreground">Changes apply when saved</span>
          </div>
          <div
            className="appearance-preview rounded-2xl border p-3"
            data-preview-theme={draft.themeMode}
            data-preview-wallpaper={draft.chatBackground}
            data-preview-spacing={draft.messageStyle}
            data-preview-corners={draft.roundedBubbles ? "rounded" : "soft"}
            data-preview-accent={draft.accent}
            style={
              draft.chatBackground === "custom"
                ? ({ "--preview-custom-bg": draft.customChatColor } as CSSProperties)
                : undefined
            }
          >
            <div className="mb-3 flex items-center gap-2 border-b border-[var(--preview-border)] pb-2">
              <span className="preview-avatar h-7 w-7 rounded-full" />
              <div>
                <p className="text-xs font-semibold">PingChat</p>
                <p className="text-[10px] opacity-65">online</p>
              </div>
            </div>
            <div className="preview-messages flex flex-col gap-2">
              <p className="preview-in message-bubble max-w-[85%] self-start rounded-2xl px-3 py-2 text-xs">
                Hey! How does this look?
              </p>
              <p className="preview-out message-bubble max-w-[85%] self-end rounded-2xl px-3 py-2 text-xs">
                Warm, clear, and just right ✨
              </p>
            </div>
            <div className="mt-3 rounded-full border border-[var(--preview-border)] px-3 py-2 text-[10px] opacity-60">
              Write a message…
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <Button type="button" variant="ghost" onClick={reset} disabled={saved}>
          <RotateCcw className="mr-2 h-4 w-4" />
          Reset preview
        </Button>
        <Button type="button" onClick={apply} disabled={saved}>
          Apply appearance
        </Button>
      </div>
    </div>
  );
}
