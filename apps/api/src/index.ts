import { Hono } from "hono";
import type { AppBindings, Env } from "./env.ts";
import { runReconciliation } from "./jobs/reconcile.ts";
import { attachSession } from "./middleware/auth.ts";
import { errorHandler } from "./middleware/errors.ts";
import { requestId } from "./middleware/request-id.ts";
import { csrfGuard, rateLimit, requestBodyLimit, securityHeaders } from "./middleware/security.ts";
import { admin } from "./routes/admin.ts";
import { catalogue } from "./routes/catalogue.ts";
import { dev } from "./routes/dev.ts";
import { health } from "./routes/health.ts";
import { loans } from "./routes/loans.ts";
import { orders } from "./routes/orders.ts";
import { quotes } from "./routes/quotes.ts";
import { webhooks } from "./routes/webhooks.ts";

const app = new Hono<AppBindings>();
app.use("*", securityHeaders);
app.use("*", requestId);
app.use("*", csrfGuard);
app.use("*", rateLimit);
app.use("*", requestBodyLimit);
app.use("*", attachSession);
app.route("/health", health);
app.route("/v1/catalogue", catalogue);
app.route("/v1/quotes", quotes);
app.route("/v1/orders", orders);
app.route("/v1/loans", loans);
app.route("/v1/webhooks", webhooks);
app.route("/v1/admin", admin);
app.route("/v1/dev", dev);
app.notFound((c) => c.json({ error: { code: "not_found", reference: c.get("requestId") } }, 404));
app.onError(errorHandler);

export default {
  fetch: app.fetch,
  // Hourly reconciliation of every non-terminal loan against the lender's view (decision D17).
  scheduled: (_event: ScheduledEvent, env: Env, ctx: ExecutionContext) => {
    ctx.waitUntil(runReconciliation(env));
  },
};

export { app };
