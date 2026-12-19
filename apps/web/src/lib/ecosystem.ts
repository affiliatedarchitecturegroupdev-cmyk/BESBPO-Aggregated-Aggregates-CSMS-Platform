export interface EcosystemLink {
  href: string;
  label: string;
  purpose: string;
  cardLabel?: string;
  shopOrder?: number;
}

export const ecosystemLinks: EcosystemLink[] = [
  { href: "https://aggregated.besbpo.co.za", label: "Company website", purpose: "The group's corporate website." },
  {
    href: "https://aaggregates.store",
    label: "Cash, EFT and card",
    cardLabel: "Core storefront",
    purpose: "Smaller purchases and other payment methods.",
    shopOrder: 4,
  },
  {
    href: "https://cod.aggregated.besbpo.co.za",
    label: "Cash on Delivery",
    cardLabel: "Cash on Delivery",
    purpose: "Pay when your order arrives.",
    shopOrder: 1,
  },
  {
    href: "https://direct.aggregated.besbpo.co.za",
    label: "Direct Desk",
    cardLabel: "Direct Desk",
    purpose: "Speak to our team directly.",
    shopOrder: 3,
  },
  {
    href: "https://escrow.aggregated.besbpo.co.za",
    label: "Escrow payments",
    cardLabel: "Escrow payments",
    purpose: "Funds held until you confirm.",
    shopOrder: 2,
  },
];

export const otherWaysToShop = ecosystemLinks.filter((link) => link.cardLabel).sort((a, b) => (a.shopOrder ?? 0) - (b.shopOrder ?? 0));
