import { Check, Laptop, Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTheme, type AccentColor } from "@/lib/theme";

interface ThemePickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const accents: Array<{ id: AccentColor; label: string; color: string }> = [
  { id: "green", label: "Emerald", color: "bg-emerald-500" },
  { id: "blue", label: "Ocean", color: "bg-blue-500" },
  { id: "purple", label: "Violet", color: "bg-violet-500" },
  { id: "orange", label: "Sunset", color: "bg-orange-500" },
  { id: "pink", label: "Rose", color: "bg-pink-500" },
];

export function ThemePickerDialog({ open, onOpenChange }: ThemePickerDialogProps) {
  const {
    themeMode,
    setThemeMode,
    accent,
    setAccent,
    chatBackground,
    setChatBackground,
    customChatColor,
    setCustomChatColor,
    messageStyle,
    setMessageStyle,
    roundedBubbles,
    setRoundedBubbles,
  } = useTheme();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Theme</DialogTitle>
        </DialogHeader>
        <p className="text-sm font-medium">Theme</p>
        <div className="grid grid-cols-3 gap-2">
          <Button
            type="button"
            variant={themeMode === "light" ? "default" : "outline"}
            onClick={() => setThemeMode("light")}
          >
            <Sun className="mr-2 h-4 w-4" /> Light
          </Button>
          <Button
            type="button"
            variant={themeMode === "dark" ? "default" : "outline"}
            onClick={() => setThemeMode("dark")}
          >
            <Moon className="mr-2 h-4 w-4" /> Dark
          </Button>
          <Button
            type="button"
            variant={themeMode === "system" ? "default" : "outline"}
            onClick={() => setThemeMode("system")}
          >
            <Laptop className="mr-2 h-4 w-4" /> System
          </Button>
        </div>
        <div>
          <p className="mb-3 text-sm font-medium">Chat background</p>
          <div className="grid grid-cols-3 gap-2">
            {(["default", "linen", "sage", "dusk", "custom"] as const).map((option) => (
              <Button
                key={option}
                type="button"
                variant={chatBackground === option ? "default" : "outline"}
                onClick={() => setChatBackground(option)}
                className="capitalize"
              >
                {option}
              </Button>
            ))}
          </div>
          {chatBackground === "custom" ? (
            <label className="mt-3 flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
              Custom color
              <input
                type="color"
                value={customChatColor}
                onChange={(event) => setCustomChatColor(event.target.value)}
                className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent"
                aria-label="Custom chat background color"
              />
            </label>
          ) : null}
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
          Rounded message bubbles
          <Switch
            checked={roundedBubbles}
            onCheckedChange={setRoundedBubbles}
            aria-label="Rounded message bubbles"
          />
        </label>
        <div>
          <p className="mb-3 text-sm font-medium">Message style</p>
          <div className="grid grid-cols-2 gap-2">
            {(["comfortable", "compact"] as const).map((option) => (
              <Button
                key={option}
                type="button"
                variant={messageStyle === option ? "default" : "outline"}
                onClick={() => setMessageStyle(option)}
                className="capitalize"
              >
                {option}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-3 text-sm font-medium">Accent color</p>
          <div className="grid grid-cols-5 gap-3">
            {accents.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={`Use ${item.label} accent`}
                onClick={() => setAccent(item.id)}
                className={`relative mx-auto h-10 w-10 rounded-full ${item.color} ring-offset-background transition-transform hover:scale-110 ${
                  accent === item.id ? "ring-2 ring-foreground ring-offset-2" : ""
                }`}
              >
                {accent === item.id ? (
                  <Check className="absolute inset-0 m-auto h-5 w-5 text-white" />
                ) : null}
              </button>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
