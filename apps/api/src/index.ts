import { Hono } from "hono";
import type { AppBindings, Env } from "./env.ts";
import { runCartReminders } from "./jobs/cart-reminders.ts";
import { runPriceLockExpiry } from "./jobs/price-lock.ts";
import { runPolling, runReconciliation } from "./jobs/reconcile.ts";
import { attachSession } from "./middleware/auth.ts";
import { errorHandler } from "./middleware/errors.ts";
import { requestId } from "./middleware/request-id.ts";
import { csrfGuard, rateLimit, requestBodyLimit, securityHeaders } from "./middleware/security.ts";
import { account } from "./routes/account.ts";
import { admin } from "./routes/admin.ts";
import { adminAnalytics } from "./routes/admin-analytics.ts";
import { adminCaseStudies } from "./routes/admin-case-studies.ts";
import { adminCreators } from "./routes/admin-creators.ts";
import { adminLoyaltyRoutes } from "./routes/admin-loyalty.ts";
import { adminPrivacy } from "./routes/admin-privacy.ts";
import { adminReturns } from "./routes/admin-returns.ts";
import { adminReviews } from "./routes/admin-reviews.ts";
import { adminSponsored } from "./routes/admin-sponsored.ts";
import { adminSuppliers } from "./routes/admin-suppliers.ts";
import { auth } from "./routes/auth.ts";
import { cart } from "./routes/cart.ts";
import { caseStudies } from "./routes/case-studies.ts";
import { catalogue } from "./routes/catalogue.ts";
import { consent } from "./routes/consent.ts";
import { creators } from "./routes/creators.ts";
import { dev } from "./routes/dev.ts";
import { health } from "./routes/health.ts";
import { invoiceImports } from "./routes/invoice-imports.ts";
import { legal } from "./routes/legal.ts";
import { loans } from "./routes/loans.ts";
import { loyalty } from "./routes/loyalty.ts";
import { notifications } from "./routes/notifications.ts";
import { orders } from "./routes/orders.ts";
import { priceAlerts } from "./routes/price-alerts.ts";
import { projects } from "./routes/projects.ts";
import { quotes } from "./routes/quotes.ts";
import { services } from "./routes/services.ts";
import { suppliers } from "./routes/suppliers.ts";
import { support } from "./routes/support.ts";
import { webhooks } from "./routes/webhooks.ts";
import { wishlist } from "./routes/wishlist.ts";
import { maintenancePlans, works } from "./routes/works.ts";

const app = new Hono<AppBindings>();
app.use("*", securityHeaders);
app.use("*", requestId);
app.use("*", attachSession);
app.use("*", csrfGuard);
app.use("*", rateLimit);
app.use("*", requestBodyLimit);
app.route("/health", health);
app.route("/v1/auth", auth);
app.route("/v1", cart);
app.route("/v1", legal);
app.route("/v1", support);
app.route("/v1/catalogue", catalogue);
app.route("/v1/creators", creators);
app.route("/v1/case-studies", caseStudies);
app.route("/v1/quotes", quotes);
app.route("/v1/orders", orders);
app.route("/v1/price-alerts", priceAlerts);
app.route("/v1/wishlist", wishlist);
app.route("/v1/services", services);
app.route("/v1/suppliers", suppliers);
app.route("/v1/projects", projects);
app.route("/v1/works", works);
app.route("/v1/maintenance-plans", maintenancePlans);
app.route("/v1/loans", loans);
app.route("/v1/loyalty", loyalty);
app.route("/v1/notifications", notifications);
app.route("/v1/account", account);
app.route("/v1/consent", consent);
app.route("/v1/webhooks", webhooks);
app.route("/v1/admin/invoice-imports", invoiceImports);
app.route("/v1/admin", adminPrivacy);
app.route("/v1/admin", adminReviews);
app.route("/v1/admin", adminReturns);
app.route("/v1/admin", adminSponsored);
app.route("/v1/admin", adminSuppliers);
app.route("/v1/admin", adminLoyaltyRoutes);
app.route("/v1/admin", adminCreators);
app.route("/v1/admin", adminCaseStudies);
app.route("/v1/admin", adminAnalytics);
app.route("/v1/admin", admin);
app.route("/v1/dev", dev);
app.notFound((c) => c.json({ error: { code: "not_found", reference: c.get("requestId") } }, 404));
app.onError(errorHandler);

export async function runScheduledJobs(env: Env, cron = "") {
  const [quotes, loans, reminders] = await Promise.all([
    runPriceLockExpiry(env),
    cron === "0 * * * *" ? runReconciliation(env) : runPolling(env),
    runCartReminders(env, undefined, cron === "0 * * * *"),
  ]);
  return { quotes, loans, reminders };
}

export default {
  fetch: app.fetch,
  // Every-minute polling with backoff; the top-of-hour run reconciles every non-terminal loan (D17).
  scheduled: (event: ScheduledEvent, env: Env, ctx: ExecutionContext) => {
    ctx.waitUntil(runScheduledJobs(env, event.cron));
  },
};

export { app };
