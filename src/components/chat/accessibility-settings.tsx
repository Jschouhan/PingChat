import { Check, Keyboard, MonitorCheck, ScanText } from "lucide-react";

import { Switch } from "@/components/ui/switch";
import { useAccessibility, type TextSize } from "@/lib/accessibility";

const textSizes: Array<{ value: TextSize; label: string; sample: string }> = [
  { value: "default", label: "Default", sample: "Aa" },
  { value: "large", label: "Large", sample: "Aa" },
  { value: "larger", label: "Larger", sample: "Aa" },
];

export function AccessibilitySettings() {
  const {
    textSize,
    setTextSize,
    highContrast,
    setHighContrast,
    reducedMotion,
    setReducedMotion,
    focusIndicators,
    setFocusIndicators,
    saveState,
  } = useAccessibility();

  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 text-sm font-medium">Text size</h3>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Text size">
          {textSizes.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={textSize === option.value}
              onClick={() => setTextSize(option.value)}
              className="rounded-xl border p-3 text-left hover:bg-accent aria-checked:border-primary aria-checked:bg-primary/5"
            >
              <span
                className={`block font-semibold ${option.value === "large" ? "text-lg" : option.value === "larger" ? "text-xl" : "text-base"}`}
              >
                {option.sample}
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">{option.label}</span>
              {textSize === option.value ? <Check className="mt-2 h-4 w-4 text-primary" /> : null}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <PreferenceSwitch
          label="High-contrast mode"
          description="Strengthen text, borders, and focus contrast."
          checked={highContrast}
          onCheckedChange={setHighContrast}
        />
        <PreferenceSwitch
          label="Reduced animations"
          description="Limit motion in transitions and animated feedback."
          checked={reducedMotion}
          onCheckedChange={setReducedMotion}
        />
        <PreferenceSwitch
          label="Visible focus indicators"
          description="Keep a clear outline around keyboard-focused controls."
          checked={focusIndicators}
          onCheckedChange={setFocusIndicators}
        />
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <AccessibilityStatus
          icon={<Keyboard />}
          title="Keyboard navigation"
          text="Available throughout PingChat"
        />
        <AccessibilityStatus
          icon={<ScanText />}
          title="Screen-reader labels"
          text="Controls include accessible names"
        />
        <AccessibilityStatus
          icon={<MonitorCheck />}
          title="Color contrast"
          text="Use high contrast for stronger separation"
        />
      </div>

      <p className="text-xs text-muted-foreground">
        Reduced motion and contrast start from your system accessibility preferences. Your saved
        choices take precedence.
      </p>
      <p className="text-xs text-muted-foreground" role="status">
        {saveState === "saving"
          ? "Saving accessibility preferences…"
          : saveState === "saved"
            ? "Accessibility preferences saved."
            : saveState === "error"
              ? "Could not save accessibility preferences. Local settings remain active."
              : null}
      </p>
    </div>
  );
}

function PreferenceSwitch({
  label,
  description,
  checked,
  onCheckedChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl border p-3">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="text-xs text-muted-foreground">{description}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={label} />
    </label>
  );
}

function AccessibilityStatus({
  icon,
  title,
  text,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="rounded-xl border p-3">
      <div className="flex items-center gap-2 text-primary">
        <span className="[&>svg]:h-4 [&>svg]:w-4">{icon}</span>
        <p className="text-xs font-medium">{title}</p>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{text}</p>
    </div>
  );
}
