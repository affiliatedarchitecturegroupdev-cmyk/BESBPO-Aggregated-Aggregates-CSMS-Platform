import type { EmailLocale } from "./emails.ts";

export type NotificationKind = "order" | "credit" | "payment" | "creator" | "price" | "system";

export interface NotificationDto {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}

export type WhatsAppTemplate = "order_update" | "payment_reminder" | "creator_payout" | "supplier_order_request";

export const WHATSAPP_TEMPLATES: readonly WhatsAppTemplate[] = [
  "order_update",
  "payment_reminder",
  "creator_payout",
  "supplier_order_request",
];

const BODY: Record<WhatsAppTemplate, Record<EmailLocale, string>> = {
  order_update: {
    en: "Hi {{1}}, order {{2}} is now {{3}}. Open the app for the full timeline.",
    zu: "Sawubona {{1}}, i-oda {{2}} isiyi-{{3}}. Vula uhlelo lokusebenza ukuze ubone umlando ogcwele.",
    af: "Hallo {{1}}, bestelling {{2}} is nou {{3}}. Maak die app oop vir die volle tydlyn.",
  },
  payment_reminder: {
    en: "Hi {{1}}, {{2}} for order {{3}} is due on {{4}}. Pay in the app to avoid a late fee.",
    zu: "Sawubona {{1}}, {{2}} ye-oda {{3}} ikhokhwa ngo-{{4}}. Khokha kuhlelo lokusebenza ukugwema imali yokubambezeleka.",
    af: "Hallo {{1}}, {{2}} vir bestelling {{3}} is betaalbaar op {{4}}. Betaal in die app om 'n laatfooi te vermy.",
  },
  creator_payout: {
    en: "Hi {{1}}, we sent {{2}} for {{3}}. Reference {{4}}.",
    zu: "Sawubona {{1}}, sithumele {{2}} ngo-{{3}}. Inombolo yesithenjwa {{4}}.",
    af: "Hallo {{1}}, ons het {{2}} vir {{3}} gestuur. Verwysing {{4}}.",
  },
  supplier_order_request: {
    en: "Hi {{1}}, order {{2}} for {{3}} needs confirmation by {{4}}.",
    zu: "Sawubona {{1}}, i-oda {{2}} ye-{{3}} idinga ukuqinisekiswa ngo-{{4}}.",
    af: "Hallo {{1}}, bestelling {{2}} vir {{3}} moet teen {{4}} bevestig word.",
  },
};

export interface WhatsAppMessage {
  template: WhatsAppTemplate;
  language: { code: EmailLocale };
  body: string;
  parameters: string[];
}

export function renderWhatsApp(template: WhatsAppTemplate, locale: EmailLocale, parameters: string[]): WhatsAppMessage {
  const body = BODY[template][locale];
  const expected = (body.match(/\{\{\d+\}\}/g) ?? []).length;
  if (parameters.length !== expected) {
    throw new Error(`${template} needs ${expected} parameters, received ${parameters.length}`);
  }
  return { template, language: { code: locale }, body, parameters };
}

export function renderWhatsAppBody(template: WhatsAppTemplate, locale: EmailLocale, parameters: string[]): string {
  return renderWhatsApp(template, locale, parameters).body.replace(
    /\{\{(\d+)\}\}/g,
    (_, index: string) => parameters[Number(index) - 1] ?? "",
  );
}
