export interface StatusPage {
  status: number;
  title: string;
  message: string;
  nextStep: string;
  retryAfter?: number;
}

export const statusPages: Record<string, StatusPage> = {
  "400": {
    status: 400,
    title: "We could not read that request",
    message: "Something in the link or form was missing or malformed. Nothing was charged.",
    nextStep: "Go back, check the fields and try again. If you followed a link, ask for a fresh one.",
  },
  "401": {
    status: 401,
    title: "Sign in to continue",
    message: "This page needs a signed-in session. Your cart is still saved on this device.",
    nextStep: "Sign in with the email you used at checkout, then open the link again.",
  },
  "403": {
    status: 403,
    title: "This area is not open to your account",
    message: "You are signed in, but this page or action is not allowed for your role.",
    nextStep: "Return to the feed or contact support if you believe you should have access.",
  },
  "404": {
    status: 404,
    title: "That page is not here",
    message: "The link may be old, or the page may have moved. Your cart and orders are unaffected.",
    nextStep: "Go back to the feed, or find an order with your order reference and email.",
  },
  "405": {
    status: 405,
    title: "That action is not allowed here",
    message: "The page was opened in a way it does not support. No data was changed.",
    nextStep: "Go back and use the buttons on the page instead of resubmitting the address.",
  },
  "408": {
    status: 408,
    title: "The request took too long",
    message: "The connection timed out before we could finish. Nothing was submitted twice.",
    nextStep: "Check your connection and try again. Your saved cart and order are unchanged.",
  },
  "409": {
    status: 409,
    title: "That action conflicts with the current state",
    message: "The order or quote changed while this page was open, so we stopped rather than guess.",
    nextStep: "Open the order again to see its latest state before trying the action.",
  },
  "410": {
    status: 410,
    title: "This page has been removed",
    message: "The link worked once but the page is no longer available.",
    nextStep: "Start again from the feed, or contact support if you need the old content.",
  },
  "429": {
    status: 429,
    title: "Too many requests",
    message: "We paused this request to protect the service. Nothing was charged or submitted.",
    nextStep: "Wait a minute, then try again. Do not refresh in a loop.",
    retryAfter: 60,
  },
  "500": {
    status: 500,
    title: "Something went wrong on our side",
    message: "The page failed before it could finish. We logged the reference below without any personal data.",
    nextStep: "Try again in a moment. If it keeps failing, send the reference to support.",
  },
  "502": {
    status: 502,
    title: "A service we depend on did not answer",
    message: "The credit or catalogue service returned an invalid response. No order was placed.",
    nextStep: "Try again shortly. If you were accepting an offer, check the order page before retrying.",
  },
  "503": {
    status: 503,
    title: "The service is temporarily unavailable",
    message: "We are doing maintenance or recovering from a fault. Your cart and orders are safe.",
    nextStep: "Try again in a few minutes. Support can check an order reference in the meantime.",
    retryAfter: 300,
  },
  "504": {
    status: 504,
    title: "A service took too long to answer",
    message: "We stopped waiting so the page would not hang. No duplicate order was created.",
    nextStep: "Try again shortly. If you were accepting an offer, open the order page first.",
  },
  maintenance: {
    status: 503,
    title: "Scheduled maintenance",
    message: "CSMS is offline for planned work. We keep this page up so you know the service is coming back.",
    nextStep: "Try again after the maintenance window. Urgent order questions can go to support.",
    retryAfter: 3600,
  },
};

export const statusFor = (code: string): StatusPage | null => statusPages[code] ?? null;

export const referenceFor = (url: URL, request: Request): string => {
  const given = url.searchParams.get("ref");
  if (given && /^[A-Za-z0-9-]{6,40}$/.test(given)) return given;
  const ray = request.headers.get("cf-ray");
  if (ray) return `ERR-${ray}`;
  return `ERR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
};
