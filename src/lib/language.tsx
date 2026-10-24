import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { messages, type LocaleKey } from "@/locales";

export const LANGUAGES = [
  { code: "en", native: "English", english: "English", dir: "ltr" },
  { code: "hi", native: "हिन्दी", english: "Hindi", dir: "ltr" },
  { code: "mr", native: "मराठी", english: "Marathi", dir: "ltr" },
  { code: "bn", native: "বাংলা", english: "Bengali", dir: "ltr" },
  { code: "ta", native: "தமிழ்", english: "Tamil", dir: "ltr" },
  { code: "te", native: "తెలుగు", english: "Telugu", dir: "ltr" },
  { code: "kn", native: "ಕನ್ನಡ", english: "Kannada", dir: "ltr" },
  { code: "ml", native: "മലയാളം", english: "Malayalam", dir: "ltr" },
  { code: "gu", native: "ગુજરાતી", english: "Gujarati", dir: "ltr" },
  { code: "pa", native: "ਪੰਜਾਬੀ", english: "Punjabi", dir: "ltr" },
  { code: "or", native: "ଓଡ଼ିଆ", english: "Odia", dir: "ltr" },
  { code: "as", native: "অসমীয়া", english: "Assamese", dir: "ltr" },
  { code: "ur", native: "اردو", english: "Urdu", dir: "rtl" },
  { code: "kok", native: "कोंकणी", english: "Konkani", dir: "ltr" },
  { code: "ks", native: "کٲشُر", english: "Kashmiri", dir: "rtl" },
  { code: "mai", native: "मैथिली", english: "Maithili", dir: "ltr" },
  { code: "sa", native: "संस्कृतम्", english: "Sanskrit", dir: "ltr" },
  { code: "es", native: "Español", english: "Spanish", dir: "ltr" },
  { code: "fr", native: "Français", english: "French", dir: "ltr" },
  { code: "de", native: "Deutsch", english: "German", dir: "ltr" },
  { code: "ar", native: "العربية", english: "Arabic", dir: "rtl" },
  { code: "pt", native: "Português", english: "Portuguese", dir: "ltr" },
  { code: "zh", native: "中文", english: "Chinese", dir: "ltr" },
] as const;

export type AppLanguage = (typeof LANGUAGES)[number]["code"];
type LanguageContextValue = {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  t: (key: LocaleKey) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function savedLanguage(): AppLanguage {
  if (typeof window === "undefined") return "en";
  const saved = localStorage.getItem("ping:language");
  if (LANGUAGES.some((item) => item.code === saved)) return saved as AppLanguage;
  // Migrate the display-string preference used by earlier versions.
  const legacy: Record<string, AppLanguage> = {
    "English (device's language)": "en",
    "à¤¹à¤¿à¤¨à¥à¤¦à¥€": "hi",
    "EspaÃ±ol": "es",
    "FranÃ§ais": "fr",
    Deutsch: "de",
    "Ø§Ù„Ø¹Ø±Ø¨ÙŠØ©": "ar",
    "PortuguÃªs": "pt",
    "ä¸­æ–‡": "zh",
  };
  if (saved && legacy[saved]) return legacy[saved];
  return "en";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(savedLanguage);
  const selected = LANGUAGES.find((item) => item.code === language) ?? LANGUAGES[0];

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = selected.dir;
  }, [language, selected.dir]);

  const value = useMemo<LanguageContextValue>(() => {
    const setLanguage = (next: AppLanguage) => {
      setLanguageState(next);
      if (typeof window !== "undefined") localStorage.setItem("ping:language", next);
    };
    const dictionary = messages[language as keyof typeof messages] ?? messages.en;
    return { language, setLanguage, t: (key) => dictionary[key] ?? messages.en[key] };
  }, [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}
