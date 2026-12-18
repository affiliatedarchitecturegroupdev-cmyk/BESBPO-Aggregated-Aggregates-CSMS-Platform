/**
 * Contract types and validators shared by the API, storefront and console.
 * Mirrors docs/specs/openapi.yaml. Money is always integer cents.
 */
import { z } from "zod";

export const ERROR_CODES = [
  "invalid_request",
  "unauthorised",
  "forbidden",
  "not_found",
  "conflict",
  "rate_limited",
  "lender_unavailable",
  "internal_error",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const centsSchema = z.number().int().min(0);
export type Cents = z.infer<typeof centsSchema>;

export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string().optional(),
    reference: z.string().optional(),
  }),
});
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;

export const errorEnvelope = (code: ErrorCode, message?: string, reference?: string): ErrorEnvelope => ({
  error: { code, ...(message ? { message } : {}), ...(reference ? { reference } : {}) },
});

export const ORDER_STATES = [
  "draft",
  "quoted",
  "credit_pending",
  "credit_approved",
  "funds_received",
  "suppliers_ordered",
  "in_delivery",
  "delivered",
  "closed",
  "credit_declined",
  "cancelled",
  "unwinding",
] as const;
export const orderStateSchema = z.enum(ORDER_STATES);
export type OrderStateName = z.infer<typeof orderStateSchema>;

export const LOAN_STATES = [
  "draft",
  "intent_created",
  "bank_checked",
  "offers_ready",
  "accepted",
  "loan_created",
  "funds_received",
  "unwinding",
  "closed",
  "declined",
  "abandoned",
  "failed",
] as const;
export const loanStateSchema = z.enum(LOAN_STATES);
export type LoanStateName = z.infer<typeof loanStateSchema>;

export const ROLES = ["agent", "manager", "finance", "mgmt", "qs"] as const;
export const roleSchema = z.enum(ROLES);
export type StaffRole = z.infer<typeof roleSchema>;

export const feeLimitSchema = z.enum(["ok", "below_minimum", "above_maximum", "empty"]);

export const priceLineSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(10_000),
  labourInLoan: z.boolean(),
});
export type PriceLineInput = z.infer<typeof priceLineSchema>;

export const priceRequestSchema = z.object({
  lines: z.array(priceLineSchema).max(200),
  surchargeMode: z.enum(["flat", "tiered"]).optional(),
  upliftPercent: z.number().min(0).max(100).optional(),
});
export type PriceRequest = z.infer<typeof priceRequestSchema>;

export const feeBreakdownSchema = z.object({
  materialsCents: centsSchema,
  labourCents: centsSchema,
  surchargeBaseCents: centsSchema,
  surchargeCents: centsSchema,
  consultationFeeCents: centsSchema,
  subtotalCents: centsSchema,
  orchestrationFeeCents: centsSchema,
  totalCents: centsSchema,
  surchargeEffectivePercent: z.number(),
  limit: feeLimitSchema,
});
export type FeeBreakdownDto = z.infer<typeof feeBreakdownSchema>;

export const pricedLineSchema = z.object({
  productId: z.string(),
  name: z.string(),
  unit: z.string(),
  quantity: z.number().int(),
  unitPriceCents: centsSchema,
  lineCents: centsSchema,
  labourInLoan: z.boolean(),
});
export type PricedLineDto = z.infer<typeof pricedLineSchema>;

export const priceResponseSchema = z.object({
  lines: z.array(pricedLineSchema),
  breakdown: feeBreakdownSchema,
});
export type PriceResponse = z.infer<typeof priceResponseSchema>;

export const deliveryMethodSchema = z.enum(["delivery", "collect"]);

export const addressSchema = z.object({
  line1: z.string().min(3).max(120),
  suburb: z.string().max(80).optional(),
  town: z.string().min(2).max(80),
  province: z.string().min(2).max(60),
  postalCode: z.string().max(10).optional(),
});
export type AddressInput = z.infer<typeof addressSchema>;

export const quoteCreateSchema = z.object({
  lines: z.array(priceLineSchema).min(1).max(200),
  labourMode: z.enum(["inside_loan", "paid_separately"]).optional(),
});
export type QuoteCreate = z.infer<typeof quoteCreateSchema>;

export const orderCreateSchema = z.object({
  quoteId: z.string().min(1),
  address: addressSchema,
  deliveryMethod: deliveryMethodSchema.default("delivery"),
  referrerCode: z.string().max(40).optional(),
  customer: z.object({ email: z.string().email(), name: z.string().max(120).optional(), mobile: z.string().max(30).optional() }).optional(),
});
export type OrderCreate = z.infer<typeof orderCreateSchema>;

export const transitionSchema = z.object({ to: orderStateSchema });
export type TransitionRequest = z.infer<typeof transitionSchema>;

export const unwindInputSchema = z.object({
  materialsPaidToSuppliersCents: centsSchema,
  unspentFundsCents: centsSchema,
  returnableSharePercent: z.number().min(0).max(100),
  handlingFeePercent: z.number().min(0).max(100),
  resaleRecoveryPercent: z.number().min(0).max(100),
  cancellationPenaltyCents: centsSchema,
});
export type UnwindInputDto = z.infer<typeof unwindInputSchema>;

export const offerAcceptSchema = z.object({
  offerId: z.string().min(1),
  termMonths: z.number().int().min(6).max(72),
  insuranceAccepted: z.boolean(),
});
export type OfferAccept = z.infer<typeof offerAcceptSchema>;

export const fundsReceivedSchema = z.object({
  amountCents: z.number().int().positive(),
  bankReference: z.string().min(1).max(80),
});
export type FundsReceived = z.infer<typeof fundsReceivedSchema>;

export const supplierPaymentPrepareSchema = z.object({
  supplierOrderId: z.string().min(1),
  amountCents: z.number().int().positive(),
  dueBy: z.string().min(1),
});
export type SupplierPaymentPrepare = z.infer<typeof supplierPaymentPrepareSchema>;

export const supplierPaymentApproveSchema = z.object({ paymentId: z.string().min(1) });
export type SupplierPaymentApprove = z.infer<typeof supplierPaymentApproveSchema>;

export const settingsWriteSchema = z.object({ key: z.string().min(1).max(80), value: z.unknown() });
export type SettingsWrite = z.infer<typeof settingsWriteSchema>;

export const productSchema = z.object({
  id: z.string(),
  classId: z.string(),
  className: z.string().optional(),
  supplierId: z.string().nullable().optional(),
  name: z.string(),
  spec: z.string().nullable().optional(),
  unit: z.string(),
  step: z.number().int(),
  basePriceCents: centsSchema,
  heavy: z.boolean(),
  pargoEligible: z.boolean(),
  department: z.string(),
  imageKey: z.string().nullable().optional(),
});
export type ProductDto = z.infer<typeof productSchema>;

export const quoteSchema = z.object({
  id: z.string(),
  status: z.enum(["open", "locked", "expired", "ordered"]),
  labourMode: z.enum(["inside_loan", "paid_separately"]),
  breakdown: feeBreakdownSchema,
  lockedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
});
export type QuoteDto = z.infer<typeof quoteSchema>;

export const orderSummarySchema = z.object({
  id: z.string(),
  orderRef: z.string(),
  state: orderStateSchema,
  totalCents: centsSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type OrderSummary = z.infer<typeof orderSummarySchema>;

/** Parse untrusted input, returning the first issue in a stable, log-safe shape. */
export function parse<T>(schema: z.ZodType<T>, value: unknown): { ok: true; value: T } | { ok: false; message: string } {
  const r = schema.safeParse(value);
  if (r.success) return { ok: true, value: r.data };
  const issue = r.error.issues[0];
  const path = issue?.path.join(".") || "body";
  return { ok: false, message: `${path}: ${issue?.message ?? "invalid"}` };
}
