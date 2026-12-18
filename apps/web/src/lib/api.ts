import type { ErrorEnvelope } from "@csms/shared";

export class ApiOffline extends Error {
  constructor() {
    super("api offline");
    this.name = "ApiOffline";
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  reference?: string;
  constructor(status: number, code: string, message?: string, reference?: string) {
    super(message ?? code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    if (reference) this.reference = reference;
  }
}

export const apiBaseUrl = (): string => (import.meta.env.API_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");

/** R2 objects are served by the API so the bucket never needs a public hostname. */
export const assetUrl = (key: string | null | undefined): string | null =>
  key ? `${apiBaseUrl()}/v1/catalogue/images/${key.split("/").map(encodeURIComponent).join("/")}` : null;

export async function api<T>(path: string, init: RequestInit & { token?: string } = {}, timeoutMs = 2500): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const { token, headers, ...rest } = init;
  try {
    const response = await fetch(`${apiBaseUrl()}${path}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        accept: "application/json",
        ...(rest.body ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as ErrorEnvelope | null;
      throw new ApiError(response.status, body?.error?.code ?? "internal_error", body?.error?.message, body?.error?.reference);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiOffline();
  } finally {
    clearTimeout(timer);
  }
}
