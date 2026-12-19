export interface StatusPage {
  key: string;
  status: number;
  retryAfter?: number;
}

const page = (status: number, retryAfter?: number): StatusPage => ({
  key: String(status),
  status,
  ...(retryAfter ? { retryAfter } : {}),
});

export const statusPages: Record<string, StatusPage> = {
  "400": page(400),
  "401": page(401),
  "403": page(403),
  "404": page(404),
  "405": page(405),
  "408": page(408),
  "409": page(409),
  "410": page(410),
  "429": page(429, 60),
  "500": page(500),
  "502": page(502),
  "503": page(503),
  "504": page(504),
  maintenance: { key: "maintenance", status: 503, retryAfter: 3600 },
};

export const statusFor = (code: string): StatusPage | null => statusPages[code] ?? null;

export const referenceFor = (url: URL, request: Request): string => {
  const given = url.searchParams.get("ref");
  if (given && /^[A-Za-z0-9-]{6,40}$/.test(given)) return given;
  const ray = request.headers.get("cf-ray");
  if (ray) return `ERR-${ray}`;
  return `ERR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
};
