import { useEffect, useState } from "react";

// Keep this aligned with the English-pivot Argos models included in the local
// LibreTranslate setup. The app's UI localization list is separate.
export const translationLanguages = [
  { code: "en", native: "English", english: "English" },
  { code: "hi", native: "हिन्दी", english: "Hindi" },
  { code: "bn", native: "বাংলা", english: "Bengali" },
  { code: "ur", native: "اردو", english: "Urdu" },
] as const;

export type TranslationLanguage = (typeof translationLanguages)[number]["code"];
const STORAGE_KEY = "ping:translation-target";
const CHANGE_EVENT = "ping:translation-target-change";

export function useTranslationPreference() {
  const [targetLanguage, setTargetLanguage] = useState<TranslationLanguage>(() => {
    if (typeof window === "undefined") return "en";
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return translationLanguages.some((item) => item.code === stored)
      ? (stored as TranslationLanguage)
      : "en";
  });

  useEffect(() => {
    const sync = () => {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (translationLanguages.some((item) => item.code === stored)) {
        setTargetLanguage(stored as TranslationLanguage);
      }
    };
    window.addEventListener(CHANGE_EVENT, sync);
    return () => window.removeEventListener(CHANGE_EVENT, sync);
  }, []);

  const saveTargetLanguage = (value: TranslationLanguage) => {
    setTargetLanguage(value);
    window.localStorage.setItem(STORAGE_KEY, value);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };

  return { targetLanguage, setTargetLanguage: saveTargetLanguage };
}
