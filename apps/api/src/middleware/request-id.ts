import type { MiddlewareHandler } from "hono";
import type { AppBindings } from "../env.ts";

/** One reference per request, echoed to the client and used in every log line. Never logs query strings. */
export const requestId: MiddlewareHandler<AppBindings> = async (c, next) => {
  const id = c.req.header("x-request-id") ?? crypto.randomUUID();
  c.set("requestId", id);
  c.header("x-request-id", id);
  const started = Date.now();
  await next();
  console.log(
    JSON.stringify({
      level: "info",
      requestId: id,
      method: c.req.method,
      path: new URL(c.req.url).pathname.replace(/\/suppliers\/applications\/[^/]+/, "/suppliers/applications/:token"),
      status: c.res.status,
      ms: Date.now() - started,
    }),
  );
};
