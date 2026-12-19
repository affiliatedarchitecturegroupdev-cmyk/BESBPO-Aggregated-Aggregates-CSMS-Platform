import { af } from "./af.ts";
import { en, type MessageKey } from "./en.ts";
import { zu } from "./zu.ts";

export type Lang = "en" | "zu" | "af";
export type { MessageKey };

export const languages: readonly { id: Lang; label: string; short: string }[] = [
  { id: "en", label: "English", short: "EN" },
  { id: "zu", label: "isiZulu", short: "ZU" },
  { id: "af", label: "Afrikaans", short: "AF" },
];

const catalogues: Record<Lang, Partial<Record<MessageKey, string>>> = { en, zu, af };

export const isLang = (value: string | null | undefined): value is Lang => value === "en" || value === "zu" || value === "af";

export function getLang(cookies: { get(name: string): { value?: string } | undefined }, search?: URLSearchParams): Lang {
  const query = search?.get("lang");
  if (isLang(query)) return query;
  const stored = cookies.get("csms_lang")?.value;
  return isLang(stored) ? stored : "en";
}

export function translate(lang: Lang, key: MessageKey, values: Record<string, string | number> = {}): string {
  const template = catalogues[lang][key] ?? en[key];
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

export const t = translate;
