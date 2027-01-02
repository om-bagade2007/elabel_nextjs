import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SUPPORTED_LANGUAGES, normalizeLanguageCode } from '@/i18n/languages';

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export default function LanguageSwitcher({ compact = false, className = '' }: LanguageSwitcherProps) {
  const { i18n, t } = useTranslation();
  const currentCode = normalizeLanguageCode(i18n.resolvedLanguage || i18n.language);
  const currentOption = SUPPORTED_LANGUAGES.find((l) => l.code === currentCode) ?? SUPPORTED_LANGUAGES[0];

  return (
    <Select value={currentCode} onValueChange={(code) => void i18n.changeLanguage(code)}>
      <SelectTrigger
        aria-label={t('nav.languageLabel')}
        className={`h-9 w-auto gap-1.5 border-input bg-background px-2.5 text-sm font-medium ${className}`}
      >
        <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
        <SelectValue>
          {compact ? currentOption.code.toUpperCase() : currentOption.nativeLabel}
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end" className="max-h-80">
        {SUPPORTED_LANGUAGES.map((lang) => (
          <SelectItem key={lang.code} value={lang.code}>
            <span className="font-medium">{lang.nativeLabel}</span>
            <span className="ml-1.5 text-xs uppercase text-muted-foreground">({lang.code})</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
