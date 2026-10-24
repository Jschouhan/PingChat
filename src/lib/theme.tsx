import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type AccentColor = "green" | "blue" | "purple" | "orange" | "pink";
export type ChatBackground = "default" | "linen" | "sage" | "dusk" | "custom";
export type MessageStyle = "comfortable" | "compact";

interface ThemeContextValue {
  theme: ResolvedTheme;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  accent: AccentColor;
  setAccent: (accent: AccentColor) => void;
  chatBackground: ChatBackground;
  setChatBackground: (background: ChatBackground) => void;
  customChatColor: string;
  setCustomChatColor: (color: string) => void;
  messageStyle: MessageStyle;
  setMessageStyle: (style: MessageStyle) => void;
  roundedBubbles: boolean;
  setRoundedBubbles: (rounded: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  themeMode: "system",
  setThemeMode: () => {},
  toggleTheme: () => {},
  accent: "green",
  setAccent: () => {},
  chatBackground: "default",
  setChatBackground: () => {},
  customChatColor: "#f3ead7",
  setCustomChatColor: () => {},
  messageStyle: "comfortable",
  setMessageStyle: () => {},
  roundedBubbles: true,
  setRoundedBubbles: () => {},
});

const STORAGE_KEY = "ping-theme";
const THEME_MODE_KEY = "ping-theme-mode";

function readThemeMode(): ThemeMode {
  if (typeof window === "undefined") return "system";
  const saved = localStorage.getItem(THEME_MODE_KEY) ?? localStorage.getItem(STORAGE_KEY);
  return saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
}

function systemTheme(): ResolvedTheme {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

/**
 * Light/dark theme provider. The initial class is applied before paint by an
 * inline script in the root route head; this provider owns runtime toggling.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readThemeMode);
  const [systemThemeValue, setSystemThemeValue] = useState<ResolvedTheme>(systemTheme);
  const [theme, setTheme] = useState<ResolvedTheme>(() =>
    themeMode === "system" ? systemTheme() : themeMode,
  );
  const [accent, setAccentState] = useState<AccentColor>(() => {
    const saved = typeof window === "undefined" ? null : localStorage.getItem("ping:accent");
    return saved === "blue" || saved === "purple" || saved === "orange" || saved === "pink"
      ? saved
      : "green";
  });
  const [chatBackground, setChatBackgroundState] = useState<ChatBackground>(() => {
    const saved =
      typeof window === "undefined" ? null : localStorage.getItem("ping:chat-background");
    return saved === "linen" || saved === "sage" || saved === "dusk" || saved === "custom"
      ? saved
      : "default";
  });
  const [customChatColor, setCustomChatColorState] = useState(
    () =>
      (typeof window === "undefined" ? null : localStorage.getItem("ping:custom-chat-color")) ??
      "#f3ead7",
  );
  const [messageStyle, setMessageStyleState] = useState<MessageStyle>(() => {
    const saved = typeof window === "undefined" ? null : localStorage.getItem("ping:message-style");
    return saved === "compact" ? "compact" : "comfortable";
  });
  const [roundedBubbles, setRoundedBubblesState] = useState(() =>
    typeof window === "undefined" ? true : localStorage.getItem("ping:rounded-bubbles") !== "false",
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemTheme = () => setSystemThemeValue(media.matches ? "dark" : "light");
    media.addEventListener("change", updateSystemTheme);
    return () => media.removeEventListener("change", updateSystemTheme);
  }, []);

  useEffect(() => {
    setTheme(themeMode === "system" ? systemThemeValue : themeMode);
  }, [systemThemeValue, themeMode]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem(STORAGE_KEY, themeMode);
      localStorage.setItem(THEME_MODE_KEY, themeMode);
    } catch {
      // storage unavailable — theme simply won't persist
    }
  }, [theme, themeMode]);
  useEffect(() => {
    document.documentElement.dataset["accent"] = accent;
    localStorage.setItem("ping:accent", accent);
  }, [accent]);
  useEffect(() => {
    document.documentElement.dataset["chatBackground"] = chatBackground;
    document.documentElement.style.setProperty("--chat-custom-bg", customChatColor);
    localStorage.setItem("ping:chat-background", chatBackground);
    localStorage.setItem("ping:custom-chat-color", customChatColor);
  }, [chatBackground, customChatColor]);
  useEffect(() => {
    document.documentElement.dataset["messageStyle"] = messageStyle;
    localStorage.setItem("ping:message-style", messageStyle);
  }, [messageStyle]);
  useEffect(() => {
    document.documentElement.dataset["messageCorners"] = roundedBubbles ? "rounded" : "soft";
    localStorage.setItem("ping:rounded-bubbles", String(roundedBubbles));
  }, [roundedBubbles]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        themeMode,
        setThemeMode: (mode) => setThemeModeState(mode),
        toggleTheme: () => setThemeModeState((mode) => (mode === "dark" ? "light" : "dark")),
        accent,
        setAccent: setAccentState,
        chatBackground,
        setChatBackground: setChatBackgroundState,
        customChatColor,
        setCustomChatColor: setCustomChatColorState,
        messageStyle,
        setMessageStyle: setMessageStyleState,
        roundedBubbles,
        setRoundedBubbles: setRoundedBubblesState,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
