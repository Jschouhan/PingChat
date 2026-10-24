import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";

export type TextSize = "default" | "large" | "larger";

interface AccessibilityPreferences {
  textSize: TextSize;
  highContrast: boolean;
  reducedMotion: boolean;
  focusIndicators: boolean;
}

interface AccessibilityContextValue extends AccessibilityPreferences {
  setTextSize: (textSize: TextSize) => void;
  setHighContrast: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
  setFocusIndicators: (enabled: boolean) => void;
  saveState: "idle" | "saving" | "saved" | "error";
}

const STORAGE_KEY = "ping-accessibility";
const defaultPreferences: AccessibilityPreferences = {
  textSize: "default",
  highContrast: false,
  reducedMotion: false,
  focusIndicators: true,
};

const AccessibilityContext = createContext<AccessibilityContextValue>({
  ...defaultPreferences,
  setTextSize: () => {},
  setHighContrast: () => {},
  setReducedMotion: () => {},
  setFocusIndicators: () => {},
  saveState: "idle",
});

function readPreferences(): AccessibilityPreferences {
  if (typeof window === "undefined") return defaultPreferences;

  try {
    const stored = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<AccessibilityPreferences> | null;
    return {
      textSize:
        stored?.textSize === "large" || stored?.textSize === "larger"
          ? stored.textSize
          : defaultPreferences.textSize,
      highContrast: stored?.highContrast ?? defaultPreferences.highContrast,
      reducedMotion: stored?.reducedMotion ?? defaultPreferences.reducedMotion,
      focusIndicators: stored?.focusIndicators ?? defaultPreferences.focusIndicators,
    };
  } catch {
    return defaultPreferences;
  }
}

function systemPreference(query: string) {
  return typeof window !== "undefined" && window.matchMedia(query).matches;
}

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<AccessibilityPreferences>(readPreferences);
  const [userId, setUserId] = useState<string | null>(null);
  const [loadedFromServer, setLoadedFromServer] = useState(false);
  const [saveState, setSaveState] = useState<AccessibilityContextValue["saveState"]>("idle");
  const [systemReducedMotion, setSystemReducedMotion] = useState(() =>
    systemPreference("(prefers-reduced-motion: reduce)"),
  );
  const [systemHighContrast, setSystemHighContrast] = useState(() =>
    systemPreference("(prefers-contrast: more)"),
  );

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!active) return;
      const id = data.user?.id;
      setUserId(id ?? null);
      if (!id) {
        setLoadedFromServer(true);
        return;
      }
      const { data: stored, error } = await supabase
        .from("user_preferences")
        .select("text_size, high_contrast, reduced_motion, focus_indicators")
        .eq("user_id", id)
        .maybeSingle();
      if (!active) return;
      if (error) {
        console.error("Could not load accessibility preferences", error);
      } else if (stored) {
        setPreferences((current) => ({
          ...current,
          textSize:
            stored.text_size === "large" || stored.text_size === "larger"
              ? stored.text_size
              : current.textSize,
          highContrast: stored.high_contrast,
          reducedMotion: stored.reduced_motion,
          focusIndicators: stored.focus_indicators,
        }));
      }
      setLoadedFromServer(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const highContrast = window.matchMedia("(prefers-contrast: more)");
    const updateSystemPreferences = () => {
      setSystemReducedMotion(reducedMotion.matches);
      setSystemHighContrast(highContrast.matches);
    };
    reducedMotion.addEventListener("change", updateSystemPreferences);
    highContrast.addEventListener("change", updateSystemPreferences);
    return () => {
      reducedMotion.removeEventListener("change", updateSystemPreferences);
      highContrast.removeEventListener("change", updateSystemPreferences);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset["textSize"] = preferences.textSize;
    document.documentElement.dataset["highContrast"] = String(
      preferences.highContrast || systemHighContrast,
    );
    document.documentElement.dataset["reducedMotion"] = String(
      preferences.reducedMotion || systemReducedMotion,
    );
    document.documentElement.dataset["focusIndicators"] = String(preferences.focusIndicators);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Accessibility settings still apply for the current session if storage is unavailable.
    }
  }, [preferences, systemHighContrast, systemReducedMotion]);

  useEffect(() => {
    if (!userId || !loadedFromServer) return;
    setSaveState("saving");
    void supabase
      .from("user_preferences")
      .upsert({
        user_id: userId,
        text_size: preferences.textSize,
        high_contrast: preferences.highContrast,
        reduced_motion: preferences.reducedMotion,
        focus_indicators: preferences.focusIndicators,
      })
      .then(({ error }) => {
        if (error) {
          console.error("Could not save accessibility preferences", error);
          setSaveState("error");
        } else {
          setSaveState("saved");
        }
      });
  }, [loadedFromServer, preferences, userId]);

  const setPreference = <K extends keyof AccessibilityPreferences>(
    key: K,
    value: AccessibilityPreferences[K],
  ) => setPreferences((current) => ({ ...current, [key]: value }));

  return (
    <AccessibilityContext.Provider
      value={{
        ...preferences,
        setTextSize: (value) => setPreference("textSize", value),
        setHighContrast: (value) => setPreference("highContrast", value),
        setReducedMotion: (value) => setPreference("reducedMotion", value),
        setFocusIndicators: (value) => setPreference("focusIndicators", value),
        saveState,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  return useContext(AccessibilityContext);
}
