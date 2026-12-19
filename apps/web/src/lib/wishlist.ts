import type { AstroCookies } from "astro";

export const WISHLIST_COOKIE = "csms_wishlist";
export interface WishlistItem {
  productId: string;
  quantity: number;
}

const MAX_ITEMS = 40;

export function readWishlist(cookies: AstroCookies): WishlistItem[] {
  const raw = cookies.get(WISHLIST_COOKIE)?.value;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is WishlistItem => Boolean(item && typeof item.productId === "string"))
      .slice(0, MAX_ITEMS)
      .map((item) => ({ productId: item.productId, quantity: Math.min(Math.max(Number(item.quantity) || 1, 1), 10_000) }));
  } catch {
    return [];
  }
}

export function writeWishlist(cookies: AstroCookies, items: WishlistItem[]): void {
  cookies.set(WISHLIST_COOKIE, JSON.stringify(items.slice(0, MAX_ITEMS)), {
    httpOnly: true,
    sameSite: "lax",
    secure: import.meta.env.PROD,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export function addToWishlist(cookies: AstroCookies, productId: string, quantity = 1): WishlistItem[] {
  const items = readWishlist(cookies);
  const existing = items.find((item) => item.productId === productId);
  if (existing) existing.quantity = Math.min(existing.quantity + quantity, 10_000);
  else items.push({ productId, quantity });
  writeWishlist(cookies, items);
  return items;
}
