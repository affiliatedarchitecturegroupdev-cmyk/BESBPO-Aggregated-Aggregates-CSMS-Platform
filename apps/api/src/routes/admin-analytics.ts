import { Hono } from "hono";
import { nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { requireAction } from "../middleware/auth.ts";

interface DayRow {
  day: string;
  orders: number;
  value_cents: number;
}

interface LoanDayRow {
  day: string;
  approved: number;
  declined: number;
}

const DAY_MS = 86_400_000;

const dayKey = (date: Date): string => date.toISOString().slice(0, 10);

const round = (value: number): number => Math.round(value);

interface ForecastSeries {
  slope: number;
  intercept: number;
  residualStd: number;
  points: number;
}

const fit = (values: number[]): ForecastSeries => {
  const n = values.length;
  if (n < 2) return { slope: 0, intercept: values[0] ?? 0, residualStd: 0, points: n };
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((sum, value) => sum + value, 0) / n;
  let numerator = 0;
  let denominator = 0;
  for (let index = 0; index < n; index += 1) {
    numerator += (index - meanX) * ((values[index] ?? 0) - meanY);
    denominator += (index - meanX) ** 2;
  }
  const slope = denominator === 0 ? 0 : numerator / denominator;
  const intercept = meanY - slope * meanX;
  const residualStd = Math.sqrt(
    values.reduce((sum, value, index) => sum + (value - (intercept + slope * index)) ** 2, 0) / Math.max(n - 2, 1),
  );
  return { slope, intercept, residualStd, points: n };
};

const forecast = (values: number[], horizon: number) => {
  const model = fit(values);
  const start = values.length;
  const daily = Array.from({ length: horizon }, (_, offset) => Math.max(0, model.intercept + model.slope * (start + offset)));
  const expected = daily.reduce((sum, value) => sum + value, 0);
  const margin = model.residualStd * 1.96 * Math.sqrt(horizon);
  return {
    expected: round(expected),
    low: round(Math.max(0, expected - margin)),
    high: round(expected + margin),
  };
};

export const adminAnalytics = new Hono<AppBindings>().get("/analytics", requireAction("view"), async (c) => {
  const requested = Number(c.req.query("days") ?? 30);
  const days = Number.isFinite(requested) ? Math.min(Math.max(Math.trunc(requested), 7), 180) : 30;
  const now = new Date();
  const from = new Date(now.getTime() - days * DAY_MS);
  const since = from.toISOString();
  const horizon = 7;
  const db = c.env.DB;

  const [totals, dailyOrders, loanDays, funnelRows, funds, payments, support, returns, suppliers, departments, supplierPerf] =
    await Promise.all([
      db
        .prepare(
          `SELECT COUNT(*) AS n, COALESCE(SUM(total_cents),0) AS gmv_cents,
             SUM(CASE WHEN state IN ('delivered','closed') THEN 1 ELSE 0 END) AS delivered,
             SUM(CASE WHEN state IN ('cancelled','credit_declined') THEN 1 ELSE 0 END) AS lost
             FROM orders WHERE created_at >= ?`,
        )
        .bind(since)
        .first<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT date(created_at) AS day, COUNT(*) AS orders, COALESCE(SUM(total_cents),0) AS value_cents
             FROM orders WHERE created_at >= ? GROUP BY day ORDER BY day`,
        )
        .bind(since)
        .all<DayRow>(),
      db
        .prepare(
          `SELECT date(created_at) AS day,
             SUM(CASE WHEN state IN ('accepted','loan_created','funds_received','closed') THEN 1 ELSE 0 END) AS approved,
             SUM(CASE WHEN state='declined' THEN 1 ELSE 0 END) AS declined
             FROM loans WHERE created_at >= ? GROUP BY day ORDER BY day`,
        )
        .bind(since)
        .all<LoanDayRow>(),
      db
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM quotes WHERE created_at >= ?) AS quotes,
             (SELECT COUNT(*) FROM orders WHERE created_at >= ?) AS orders,
             (SELECT COUNT(*) FROM loans WHERE created_at >= ? AND state IN ('accepted','loan_created','funds_received','closed')) AS approved,
             (SELECT COUNT(*) FROM funds_receipts WHERE received_at >= ?) AS funded,
             (SELECT COUNT(*) FROM orders WHERE created_at >= ? AND state IN ('delivered','closed')) AS delivered`,
        )
        .bind(since, since, since, since, since)
        .first<Record<string, unknown>>(),
      db
        .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents),0) AS total_cents FROM funds_receipts WHERE received_at >= ?")
        .bind(since)
        .first<Record<string, unknown>>(),
      db
        .prepare(
          "SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents),0) AS total_cents FROM supplier_payments WHERE paid_at IS NOT NULL AND paid_at >= ?",
        )
        .bind(since)
        .first<Record<string, unknown>>(),
      db.prepare("SELECT COUNT(*) AS n FROM support_tickets WHERE state NOT IN ('closed','resolved')").first<Record<string, unknown>>(),
      db.prepare("SELECT COUNT(*) AS n FROM order_returns WHERE requested_at >= ?").bind(since).first<Record<string, unknown>>(),
      db.prepare("SELECT COUNT(*) AS n FROM suppliers WHERE status='active'").first<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT p.department AS department, COUNT(DISTINCT o.id) AS orders, COALESCE(SUM(ql.line_cents),0) AS value_cents
             FROM quote_lines ql
             JOIN orders o ON o.quote_id = ql.quote_id
             JOIN products p ON p.id = ql.product_id
             WHERE o.created_at >= ? AND o.state NOT IN ('cancelled','credit_declined')
             GROUP BY p.department ORDER BY value_cents DESC LIMIT 8`,
        )
        .bind(since)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT s.legal_name AS supplier, COUNT(so.id) AS orders, COALESCE(SUM(so.amount_cents),0) AS value_cents,
             SUM(CASE WHEN so.confirmed_at IS NOT NULL AND julianday(so.confirmed_at) <= julianday(o.created_at) + 4.0/24 THEN 1 ELSE 0 END) AS on_time,
             SUM(CASE WHEN so.confirmed_at IS NOT NULL THEN 1 ELSE 0 END) AS confirmed,
             AVG(CASE WHEN so.confirmed_at IS NOT NULL THEN (julianday(so.confirmed_at) - julianday(o.created_at)) * 24 END) AS avg_hours
             FROM supplier_orders so
             JOIN suppliers s ON s.id = so.supplier_id
             JOIN orders o ON o.id = so.order_id
             WHERE o.created_at >= ?
             GROUP BY s.id ORDER BY value_cents DESC LIMIT 10`,
        )
        .bind(since)
        .all<Record<string, unknown>>(),
    ]);

  const orderMap = new Map(dailyOrders.results.map((row) => [row.day, row]));
  const loanMap = new Map(loanDays.results.map((row) => [row.day, row]));
  const daily: { date: string; orders: number; valueCents: number; approved: number; declined: number }[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = dayKey(new Date(from.getTime() + offset * DAY_MS));
    const order = orderMap.get(date);
    const loan = loanMap.get(date);
    daily.push({
      date,
      orders: Number(order?.orders ?? 0),
      valueCents: Number(order?.value_cents ?? 0),
      approved: Number(loan?.approved ?? 0),
      declined: Number(loan?.declined ?? 0),
    });
  }

  const ordersForecast = forecast(
    daily.map((row) => row.orders),
    horizon,
  );
  const gmvForecast = forecast(
    daily.map((row) => row.valueCents),
    horizon,
  );
  const approvedTotal = daily.reduce((sum, row) => sum + row.approved, 0);
  const declinedTotal = daily.reduce((sum, row) => sum + row.declined, 0);
  const decided = approvedTotal + declinedTotal;
  const orderCount = Number(totals?.n ?? 0);
  const delivered = Number(totals?.delivered ?? 0);
  const forecastDaily = Array.from({ length: horizon }, (_, offset) => {
    const date = new Date(now.getTime() + (offset + 1) * DAY_MS);
    const index = daily.length + offset;
    const orderModel = fit(daily.map((row) => row.orders));
    const valueModel = fit(daily.map((row) => row.valueCents));
    return {
      date: dayKey(date),
      orders: round(Math.max(0, orderModel.intercept + orderModel.slope * index)),
      valueCents: round(Math.max(0, valueModel.intercept + valueModel.slope * index)),
    };
  });
  const confidence = daily.length >= 30 ? "high" : daily.length >= 14 ? "medium" : "low";

  return c.json({
    window: { days, from: since, to: now.toISOString() },
    kpis: {
      orders: orderCount,
      gmvCents: Number(totals?.gmv_cents ?? 0),
      averageOrderCents: orderCount === 0 ? 0 : round(Number(totals?.gmv_cents ?? 0) / orderCount),
      deliveredOrders: delivered,
      lostOrders: Number(totals?.lost ?? 0),
      approvalRatePct: decided === 0 ? 0 : round((approvedTotal / decided) * 1000) / 10,
      fundsReceivedCents: Number(funds?.total_cents ?? 0),
      fundsReceipts: Number(funds?.n ?? 0),
      supplierPaidCents: Number(payments?.total_cents ?? 0),
      supplierPayments: Number(payments?.n ?? 0),
      openSupportTickets: Number(support?.n ?? 0),
      returnRatePct: delivered === 0 ? 0 : round((Number(returns?.n ?? 0) / delivered) * 1000) / 10,
      activeSuppliers: Number(suppliers?.n ?? 0),
    },
    funnel: [
      { key: "quotes", label: "Quotes", count: Number(funnelRows?.quotes ?? 0) },
      { key: "orders", label: "Orders", count: Number(funnelRows?.orders ?? 0) },
      { key: "approved", label: "Credit approved", count: Number(funnelRows?.approved ?? 0) },
      { key: "funded", label: "Funds received", count: Number(funnelRows?.funded ?? 0) },
      { key: "delivered", label: "Delivered", count: Number(funnelRows?.delivered ?? 0) },
    ],
    daily,
    forecast: {
      method: "least_squares",
      horizonDays: horizon,
      confidence,
      orders: ordersForecast,
      gmvCents: gmvForecast,
      daily: forecastDaily,
    },
    departments: departments.results.map((row) => ({
      department: String(row.department),
      orders: Number(row.orders),
      valueCents: Number(row.value_cents),
    })),
    supplierPerformance: supplierPerf.results.map((row) => {
      const confirmed = Number(row.confirmed ?? 0);
      return {
        supplier: String(row.supplier),
        orders: Number(row.orders),
        valueCents: Number(row.value_cents),
        onTimePct: confirmed === 0 ? null : round((Number(row.on_time ?? 0) / confirmed) * 1000) / 10,
        averageConfirmHours: row.avg_hours === null ? null : round(Number(row.avg_hours) * 10) / 10,
      };
    }),
    generatedAt: nowIso(),
  });
});
