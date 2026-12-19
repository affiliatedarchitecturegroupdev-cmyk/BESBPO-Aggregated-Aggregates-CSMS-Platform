import type { MessageKey } from "../i18n/index.ts";

export interface EcosystemLink {
  href: string;
  labelKey: MessageKey;
  purposeKey: MessageKey;
  cardLabelKey?: MessageKey;
  shopOrder?: number;
}

export const ecosystemLinks: EcosystemLink[] = [
  { href: "https://aggregated.besbpo.co.za", labelKey: "ecosystem.company", purposeKey: "ecosystem.purpose.company" },
  {
    href: "https://aaggregates.store",
    labelKey: "ecosystem.cash",
    cardLabelKey: "ecosystem.card.core",
    purposeKey: "ecosystem.purpose.cash",
    shopOrder: 4,
  },
  {
    href: "https://cod.aggregated.besbpo.co.za",
    labelKey: "ecosystem.cod",
    cardLabelKey: "ecosystem.cod",
    purposeKey: "ecosystem.purpose.cod",
    shopOrder: 1,
  },
  {
    href: "https://direct.aggregated.besbpo.co.za",
    labelKey: "ecosystem.direct",
    cardLabelKey: "ecosystem.direct",
    purposeKey: "ecosystem.purpose.direct",
    shopOrder: 3,
  },
  {
    href: "https://escrow.aggregated.besbpo.co.za",
    labelKey: "ecosystem.escrow",
    cardLabelKey: "ecosystem.escrow",
    purposeKey: "ecosystem.purpose.escrow",
    shopOrder: 2,
  },
];

export const otherWaysToShop = ecosystemLinks.filter((link) => link.cardLabelKey).sort((a, b) => (a.shopOrder ?? 0) - (b.shopOrder ?? 0));
