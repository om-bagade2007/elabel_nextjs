export interface LanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
}

/**
 * All 24 official European Union languages supported by Open E-Label.
 */
export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'it', label: 'Italian', nativeLabel: 'Italiano' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português' },
  { code: 'nl', label: 'Dutch', nativeLabel: 'Nederlands' },
  { code: 'pl', label: 'Polish', nativeLabel: 'Polski' },
  { code: 'ro', label: 'Romanian', nativeLabel: 'Română' },
  { code: 'cs', label: 'Czech', nativeLabel: 'Čeština' },
  { code: 'el', label: 'Greek', nativeLabel: 'Ελληνικά' },
  { code: 'hu', label: 'Hungarian', nativeLabel: 'Magyar' },
  { code: 'sv', label: 'Swedish', nativeLabel: 'Svenska' },
  { code: 'bg', label: 'Bulgarian', nativeLabel: 'Български' },
  { code: 'da', label: 'Danish', nativeLabel: 'Dansk' },
  { code: 'fi', label: 'Finnish', nativeLabel: 'Suomi' },
  { code: 'sk', label: 'Slovak', nativeLabel: 'Slovenčina' },
  { code: 'hr', label: 'Croatian', nativeLabel: 'Hrvatski' },
  { code: 'sl', label: 'Slovenian', nativeLabel: 'Slovenščina' },
  { code: 'lt', label: 'Lithuanian', nativeLabel: 'Lietuvių' },
  { code: 'lv', label: 'Latvian', nativeLabel: 'Latviešu' },
  { code: 'et', label: 'Estonian', nativeLabel: 'Eesti' },
  { code: 'mt', label: 'Maltese', nativeLabel: 'Malti' },
  { code: 'ga', label: 'Irish', nativeLabel: 'Gaeilge' },
] as const;

export const EU_24_LANGUAGE_CODES = SUPPORTED_LANGUAGES.map((l) => l.code);

export const DEFAULT_LANGUAGE = 'en';

export function normalizeLanguageCode(code?: string | null): string {
  if (!code) return DEFAULT_LANGUAGE;
  const base = code.toLowerCase().split('-')[0];
  return SUPPORTED_LANGUAGES.some((l) => l.code === base) ? base : DEFAULT_LANGUAGE;
}
