import type { AstroCookies } from "astro";

export const CHECKOUT_COOKIE = "csms_checkout";

export interface CheckoutDetails {
  email: string;
  name: string;
  mobile: string;
  voucherCode: string;
  line1: string;
  suburb: string;
  town: string;
  province: string;
  postalCode: string;
  deliveryMethod: "delivery" | "collect";
  term: number;
  offerId: string;
  insurance: boolean;
  orderRef: string;
}

export const emptyCheckout: CheckoutDetails = {
  email: "",
  name: "",
  mobile: "",
  voucherCode: "",
  line1: "",
  suburb: "",
  town: "",
  province: "",
  postalCode: "",
  deliveryMethod: "delivery",
  term: 48,
  offerId: "",
  insurance: false,
  orderRef: "",
};

export function readCheckout(cookies: AstroCookies): CheckoutDetails {
  const raw = cookies.get(CHECKOUT_COOKIE)?.value;
  if (!raw) return { ...emptyCheckout };
  try {
    return { ...emptyCheckout, ...(JSON.parse(raw) as Partial<CheckoutDetails>) };
  } catch {
    return { ...emptyCheckout };
  }
}

export function writeCheckout(cookies: AstroCookies, details: CheckoutDetails): void {
  cookies.set(CHECKOUT_COOKIE, JSON.stringify(details), {
    httpOnly: true,
    sameSite: "lax",
    secure: import.meta.env.PROD,
    path: "/",
    maxAge: 60 * 60 * 6,
  });
}

export function clearCheckout(cookies: AstroCookies): void {
  cookies.delete(CHECKOUT_COOKIE, { path: "/" });
}
