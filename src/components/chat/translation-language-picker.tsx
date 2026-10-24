import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { translationLanguages, type TranslationLanguage } from "@/lib/translation-preference";

export function TranslationLanguagePicker({
  value,
  onChange,
}: {
  value: TranslationLanguage;
  onChange: (value: TranslationLanguage) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as TranslationLanguage)}>
      <SelectTrigger aria-label="Preferred translation language" className="w-full max-w-sm">
        <SelectValue placeholder="Choose a language" />
      </SelectTrigger>
      <SelectContent>
        {translationLanguages.map((language) => (
          <SelectItem key={language.code} value={language.code}>
            {language.native} — {language.english}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
