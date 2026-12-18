/** Only follow a referer back to our own origin, so a form post cannot become an open redirect. */
export function backTo(request: Request, fallback: string): string {
  const referer = request.headers.get("referer");
  if (!referer) return fallback;
  try {
    const url = new URL(referer);
    return url.origin === new URL(request.url).origin ? `${url.pathname}${url.search}` : fallback;
  } catch {
    return fallback;
  }
}

export function field(form: FormData, key: string, max = 200): string {
  return String(form.get(key) ?? "")
    .trim()
    .slice(0, max);
}
