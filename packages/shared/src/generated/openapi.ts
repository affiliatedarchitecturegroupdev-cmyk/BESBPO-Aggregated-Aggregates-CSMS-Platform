// Generated from docs/specs/openapi.yaml by tools/generate-schemas.mjs. Do not edit by hand.
import { z } from "zod";
export const ERROR_CODE_VALUES = ["invalid_request", "unauthorised", "forbidden", "not_found", "conflict", "rate_limited", "credit_declined", "lender_unavailable", "internal_error"] as const;
export type ErrorCode = (typeof ERROR_CODE_VALUES)[number];
export const errorCodeSchema = z.enum(ERROR_CODE_VALUES);

export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string().optional(),
    reference: z.string().optional(),
  }),
});
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;

export const centsSchema = z.number().int().min(0);
export type Cents = z.infer<typeof centsSchema>;

export const ORDER_STATE_VALUES = ["draft", "quoted", "credit_pending", "credit_approved", "funds_received", "suppliers_ordered", "in_delivery", "delivered", "closed", "credit_declined", "cancelled", "unwinding"] as const;
export type OrderState = (typeof ORDER_STATE_VALUES)[number];
export const orderStateSchema = z.enum(ORDER_STATE_VALUES);

export const LOAN_STATE_VALUES = ["draft", "intent_created", "bank_checked", "offers_ready", "accepted", "loan_created", "funds_received", "unwinding", "closed", "declined", "abandoned", "failed"] as const;
export type LoanState = (typeof LOAN_STATE_VALUES)[number];
export const loanStateSchema = z.enum(LOAN_STATE_VALUES);

export const STAFF_ROLE_VALUES = ["agent", "manager", "finance", "mgmt", "qs"] as const;
export type StaffRole = (typeof STAFF_ROLE_VALUES)[number];
export const staffRoleSchema = z.enum(STAFF_ROLE_VALUES);

export const FEE_LIMIT_VALUES = ["ok", "below_minimum", "above_maximum", "empty"] as const;
export type FeeLimit = (typeof FEE_LIMIT_VALUES)[number];
export const feeLimitSchema = z.enum(FEE_LIMIT_VALUES);

export const DELIVERY_METHOD_VALUES = ["delivery", "collect"] as const;
export type DeliveryMethod = (typeof DELIVERY_METHOD_VALUES)[number];
export const deliveryMethodSchema = z.enum(DELIVERY_METHOD_VALUES);

export const LABOUR_MODE_VALUES = ["inside_loan", "paid_separately"] as const;
export type LabourMode = (typeof LABOUR_MODE_VALUES)[number];
export const labourModeSchema = z.enum(LABOUR_MODE_VALUES);

export const QUOTE_STATUS_VALUES = ["open", "locked", "expired", "ordered"] as const;
export type QuoteStatus = (typeof QUOTE_STATUS_VALUES)[number];
export const quoteStatusSchema = z.enum(QUOTE_STATUS_VALUES);

export const SURCHARGE_MODE_VALUES = ["flat", "tiered"] as const;
export type SurchargeMode = (typeof SURCHARGE_MODE_VALUES)[number];
export const surchargeModeSchema = z.enum(SURCHARGE_MODE_VALUES);

export const priceLineSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(10000),
  labourInLoan: z.boolean(),
});
export type PriceLine = z.infer<typeof priceLineSchema>;

export const priceRequestSchema = z.object({
  lines: z.array(priceLineSchema).max(200),
  surchargeMode: surchargeModeSchema.optional(),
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
export type FeeBreakdown = z.infer<typeof feeBreakdownSchema>;

export const pricedLineSchema = z.object({
  productId: z.string(),
  name: z.string(),
  unit: z.string(),
  quantity: z.number().int(),
  unitPriceCents: centsSchema,
  lineCents: centsSchema,
  labourInLoan: z.boolean(),
});
export type PricedLine = z.infer<typeof pricedLineSchema>;

export const priceResponseSchema = z.object({
  lines: z.array(pricedLineSchema),
  breakdown: feeBreakdownSchema,
});
export type PriceResponse = z.infer<typeof priceResponseSchema>;

export const addressSchema = z.object({
  line1: z.string().min(3).max(120),
  suburb: z.string().max(80).optional(),
  town: z.string().min(2).max(80),
  province: z.string().min(2).max(60),
  postalCode: z.string().max(10).optional(),
});
export type Address = z.infer<typeof addressSchema>;

export const quoteCreateSchema = z.object({
  lines: z.array(priceLineSchema).min(1).max(200),
  labourMode: labourModeSchema.optional(),
  voucherCode: z.string().max(40).optional(),
});
export type QuoteCreate = z.infer<typeof quoteCreateSchema>;

export const customerSchema = z.object({
  email: z.string().email(),
  name: z.string().max(120).optional(),
  mobile: z.string().max(30).optional(),
});
export type Customer = z.infer<typeof customerSchema>;

export const orderCreateSchema = z.object({
  quoteId: z.string().min(1),
  address: addressSchema,
  deliveryMethod: deliveryMethodSchema.default("delivery"),
  referrerCode: z.string().max(40).optional(),
  customer: customerSchema.optional(),
});
export type OrderCreate = z.infer<typeof orderCreateSchema>;

export const transitionRequestSchema = z.object({
  to: orderStateSchema,
});
export type TransitionRequest = z.infer<typeof transitionRequestSchema>;

export const unwindInputSchema = z.object({
  materialsPaidToSuppliersCents: centsSchema,
  unspentFundsCents: centsSchema,
  returnableSharePercent: z.number().min(0).max(100),
  handlingFeePercent: z.number().min(0).max(100),
  resaleRecoveryPercent: z.number().min(0).max(100),
  cancellationPenaltyCents: centsSchema,
});
export type UnwindInput = z.infer<typeof unwindInputSchema>;

export const unwindStartSchema = z.object({
  materialsPaidToSuppliersCents: centsSchema,
  unspentFundsCents: centsSchema,
  returnableSharePercent: z.number().int().min(0).max(100),
  handlingFeePercent: z.number().int().min(0).max(100),
  resaleRecoveryPercent: z.number().int().min(0).max(100),
  supplierNotes: z.string().max(1000).optional(),
});
export type UnwindStart = z.infer<typeof unwindStartSchema>;

export const unwindCompleteSchema = z.object({
  lenderRefundRef: z.string().min(2).max(120),
  actualSupplierRecoveryCents: centsSchema.optional(),
  notes: z.string().max(1000).optional(),
});
export type UnwindComplete = z.infer<typeof unwindCompleteSchema>;

export const offerAcceptSchema = z.object({
  offerId: z.string().min(1),
  termMonths: z.number().int().min(6).max(72),
  insuranceAccepted: z.boolean(),
});
export type OfferAccept = z.infer<typeof offerAcceptSchema>;

export const fundsReceivedSchema = z.object({
  amountCents: z.number().int().min(1),
  bankReference: z.string().min(1).max(80),
});
export type FundsReceived = z.infer<typeof fundsReceivedSchema>;

export const retentionRunRequestSchema = z.object({
  dryRun: z.boolean().optional(),
  notes: z.string().max(500).optional(),
});
export type RetentionRunRequest = z.infer<typeof retentionRunRequestSchema>;

export const breachOpenSchema = z.object({
  discoveredAt: z.string(),
  occurredAt: z.string().optional(),
  description: z.string().min(10).max(2000),
  dataCategories: z.string().min(3).max(500),
  affectedCount: z.number().int().min(0),
  riskLevel: z.enum(["low", "medium", "high"]),
  containment: z.string().max(2000).optional(),
});
export type BreachOpen = z.infer<typeof breachOpenSchema>;

export const breachUpdateSchema = z.object({
  status: z.enum(["open", "contained", "closed"]).optional(),
  containment: z.string().max(2000).optional(),
  notifiedRegulatorAt: z.string().optional(),
  notifiedSubjectsAt: z.string().optional(),
});
export type BreachUpdate = z.infer<typeof breachUpdateSchema>;

export const supplierOrderPlaceSchema = z.object({
  supplierId: z.string().min(1),
  amountCents: z.number().int().min(1),
});
export type SupplierOrderPlace = z.infer<typeof supplierOrderPlaceSchema>;

export const supplierOrderDeclineSchema = z.object({
  reason: z.string().min(5).max(500),
});
export type SupplierOrderDecline = z.infer<typeof supplierOrderDeclineSchema>;

export const supplierOrderSchema = z.object({
  id: z.string(),
  state: z.enum(["placed", "confirmed", "dispatched", "delivered", "failed", "remedied", "cancelled"]),
  amountCents: z.number().int().min(0),
  channel: z.enum(["email", "portal", "whatsapp"]),
  sentAt: z.string().nullable().optional(),
  confirmDueAt: z.string(),
  confirmedAt: z.string().nullable().optional(),
  declineReason: z.string().nullable().optional(),
});
export type SupplierOrder = z.infer<typeof supplierOrderSchema>;

export const supplierPaymentPrepareSchema = z.object({
  supplierOrderId: z.string().min(1),
  amountCents: z.number().int().min(1),
  dueBy: z.string().min(1),
});
export type SupplierPaymentPrepare = z.infer<typeof supplierPaymentPrepareSchema>;

export const supplierPaymentApproveSchema = z.object({
  paymentId: z.string().min(1),
});
export type SupplierPaymentApprove = z.infer<typeof supplierPaymentApproveSchema>;

export const settingsWriteSchema = z.object({
  key: z.string().min(1).max(80),
  value: z.unknown(),
});
export type SettingsWrite = z.infer<typeof settingsWriteSchema>;

export const productReviewSchema = z.object({
  id: z.string(),
  rating: z.number().int().min(1).max(5),
  title: z.string().nullable().optional(),
  body: z.string(),
  createdAt: z.string(),
});
export type ProductReview = z.infer<typeof productReviewSchema>;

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
  brand: z.string(),
  imageKey: z.string().nullable().optional(),
  classImageKey: z.string().nullable().optional(),
  reviews: z.array(productReviewSchema).optional(),
  ratingAverage: z.number().nullable().optional(),
  ratingCount: z.number().int().optional(),
});
export type Product = z.infer<typeof productSchema>;

export const headlineItemSchema = z.object({
  classId: z.string(),
  className: z.string(),
  department: z.string(),
  rank: z.number().int().min(1),
  source: z.enum(["manual", "research", "sales"]),
  note: z.string().nullable().optional(),
  product: productSchema,
});
export type HeadlineItem = z.infer<typeof headlineItemSchema>;

export const priceAlertSchema = z.object({
  id: z.string(),
  productId: z.string(),
  productName: z.string(),
  unit: z.string(),
  currentPriceCents: centsSchema,
  targetPriceCents: z.number().int().min(0).nullable().optional(),
  status: z.enum(["active", "cancelled"]),
  createdAt: z.string(),
  lastNotifiedAt: z.string().nullable().optional(),
});
export type PriceAlert = z.infer<typeof priceAlertSchema>;

export const priceAlertDemandSchema = z.object({
  productId: z.string(),
  name: z.string(),
  unit: z.string(),
  currentPriceCents: centsSchema,
  activeAlerts: z.number().int().min(0),
  lowestTargetCents: z.number().int().min(0).nullable().optional(),
});
export type PriceAlertDemand = z.infer<typeof priceAlertDemandSchema>;

export const supportTicketWriteSchema = z.object({
  fullName: z.string().max(120),
  email: z.string().email().max(200),
  subject: z.string().max(160),
  message: z.string().max(4000),
  category: z.enum(["order", "payment", "delivery", "product", "account", "complaint", "other"]),
  orderReference: z.string().max(80).nullable().optional(),
  complaint: z.boolean().optional(),
});
export type SupportTicketWrite = z.infer<typeof supportTicketWriteSchema>;

export const supportTicketLookupSchema = z.object({
  reference: z.string().max(40),
  email: z.string().email().max(200),
});
export type SupportTicketLookup = z.infer<typeof supportTicketLookupSchema>;

export const supportTicketMessageWriteSchema = z.object({
  body: z.string().max(4000),
});
export type SupportTicketMessageWrite = z.infer<typeof supportTicketMessageWriteSchema>;

export const supportTicketReplySchema = z.object({
  body: z.string().max(4000),
  state: z.enum(["open", "in_progress", "waiting_customer", "resolved", "closed"]).optional(),
});
export type SupportTicketReply = z.infer<typeof supportTicketReplySchema>;

export const supportTicketStateSchema = z.object({
  state: z.enum(["open", "in_progress", "waiting_customer", "resolved", "closed"]),
});
export type SupportTicketState = z.infer<typeof supportTicketStateSchema>;

export const supportTicketAssignSchema = z.object({
  assignee: z.string().max(200),
});
export type SupportTicketAssign = z.infer<typeof supportTicketAssignSchema>;

export const supportTicketMessageSchema = z.object({
  id: z.string(),
  authorKind: z.enum(["customer", "staff", "system"]),
  authorName: z.string().nullable().optional(),
  body: z.string(),
  createdAt: z.string(),
});
export type SupportTicketMessage = z.infer<typeof supportTicketMessageSchema>;

export const supportTicketSchema = z.object({
  reference: z.string(),
  subject: z.string(),
  state: z.enum(["open", "in_progress", "waiting_customer", "resolved", "closed"]),
  category: z.enum(["order", "payment", "delivery", "product", "account", "complaint", "other"]),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  complaint: z.boolean(),
  fullName: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  orderReference: z.string().nullable().optional(),
  assignedTo: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  closedAt: z.string().nullable().optional(),
  messages: z.array(supportTicketMessageSchema).optional(),
});
export type SupportTicket = z.infer<typeof supportTicketSchema>;

export const supportTicketSummarySchema = z.object({
  reference: z.string(),
  subject: z.string(),
  state: z.enum(["open", "in_progress", "waiting_customer", "resolved", "closed"]),
  category: z.enum(["order", "payment", "delivery", "product", "account", "complaint", "other"]),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  complaint: z.boolean(),
  fullName: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  assignedTo: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SupportTicketSummary = z.infer<typeof supportTicketSummarySchema>;

export const legalSectionSchema = z.object({
  heading: z.string().max(200),
  body: z.array(z.string().max(2000)).min(1).max(20),
});
export type LegalSection = z.infer<typeof legalSectionSchema>;

export const legalDocSchema = z.object({
  slug: z.string(),
  title: z.string(),
  intro: z.string(),
  sections: z.array(legalSectionSchema),
  version: z.number().int().min(1),
  status: z.enum(["draft", "published"]).optional(),
  reviewReference: z.string().nullable().optional(),
  publishedAt: z.string().nullable().optional(),
});
export type LegalDoc = z.infer<typeof legalDocSchema>;

export const legalDocWriteSchema = z.object({
  title: z.string().max(160),
  intro: z.string().max(2000),
  sections: z.array(legalSectionSchema).min(1).max(30),
  note: z.string().max(500).optional(),
});
export type LegalDocWrite = z.infer<typeof legalDocWriteSchema>;

export const legalPublishSchema = z.object({
  version: z.number().int().min(1),
  reviewReference: z.string().min(3).max(300),
});
export type LegalPublish = z.infer<typeof legalPublishSchema>;

export const reviewSubmitSchema = z.object({
  productId: z.string(),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(120).optional(),
  body: z.string().min(10).max(2000),
});
export type ReviewSubmit = z.infer<typeof reviewSubmitSchema>;

export const reviewModerateSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().max(500).optional(),
});
export type ReviewModerate = z.infer<typeof reviewModerateSchema>;

export const returnItemRequestSchema = z.object({
  productId: z.string(),
  quantity: z.number().int().min(1),
});
export type ReturnItemRequest = z.infer<typeof returnItemRequestSchema>;

export const returnRequestSchema = z.object({
  kind: z.enum(["return", "exchange"]),
  reason: z.enum(["damaged", "wrong", "faulty", "not_needed", "other"]),
  detail: z.string().max(1000).optional(),
  refundMethod: z.enum(["original_card", "eft", "credit_note"]).optional(),
  items: z.array(returnItemRequestSchema).min(1),
});
export type ReturnRequest = z.infer<typeof returnRequestSchema>;

export const returnTransitionSchema = z.object({
  status: z.enum(["approved", "rejected", "received", "cancelled", "refunded", "exchanged"]),
  note: z.string().max(1000).optional(),
  refundMethod: z.enum(["original_card", "eft", "credit_note"]).optional(),
  refundCents: z.number().int().min(0).optional(),
});
export type ReturnTransition = z.infer<typeof returnTransitionSchema>;

export const sponsoredCardSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  targetUrl: z.string(),
  placement: z.enum(["home", "search", "product"]),
  productId: z.string().nullable().optional(),
  productName: z.string().nullable().optional(),
});
export type SponsoredCard = z.infer<typeof sponsoredCardSchema>;

export const guestOrderLookupSchema = z.object({
  ref: z.string().max(40),
  contact: z.string().max(160),
});
export type GuestOrderLookup = z.infer<typeof guestOrderLookupSchema>;

export const cartReminderSchema = z.object({
  email: z.string().email(),
  locale: z.enum(["en", "zu", "af"]).optional(),
  consent: z.boolean(),
  lines: z.array(z.object({
    productId: z.string(),
    quantity: z.number().int().min(1).max(10000),
    labourInLoan: z.boolean().optional(),
  })).min(1).max(40),
});
export type CartReminder = z.infer<typeof cartReminderSchema>;

export const sponsoredCardSubmitSchema = z.object({
  title: z.string().min(3).max(120),
  body: z.string().min(10).max(500),
  targetUrl: z.string(),
  placement: z.enum(["home", "search", "product"]).optional(),
  supplierId: z.string().optional(),
  productId: z.string().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
});
export type SponsoredCardSubmit = z.infer<typeof sponsoredCardSubmitSchema>;

export const sponsoredCardModerateSchema = z.object({
  decision: z.enum(["approve", "reject", "pause", "resume"]),
  note: z.string().max(500).optional(),
});
export type SponsoredCardModerate = z.infer<typeof sponsoredCardModerateSchema>;

export const merchRailSchema = z.object({
  id: z.string(),
  kind: z.enum(["best_sellers", "new_arrivals", "budget", "recently_viewed"]),
  title: z.string(),
  items: z.array(productSchema),
});
export type MerchRail = z.infer<typeof merchRailSchema>;

export const templateLineSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  quantity: z.number(),
  unit: z.string(),
  tier: z.enum(["essential", "recommended", "optional"]),
  zone: z.string(),
  reason: z.string(),
  basePriceCents: centsSchema,
});
export type TemplateLine = z.infer<typeof templateLineSchema>;

export const tierCountSchema = z.object({
  selected: z.number().int(),
  total: z.number().int(),
});
export type TierCount = z.infer<typeof tierCountSchema>;

export const completenessSchema = z.object({
  percent: z.number().int(),
  essential: tierCountSchema,
  recommended: tierCountSchema,
  optional: tierCountSchema,
});
export type Completeness = z.infer<typeof completenessSchema>;

export const templateInputSchema = z.object({
  key: z.string(),
  label: z.string(),
  unit: z.string(),
  min: z.number(),
  max: z.number(),
  step: z.number(),
  value: z.number(),
});
export type TemplateInput = z.infer<typeof templateInputSchema>;

export const templateSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  status: z.string(),
  validatedRole: z.string().nullable().optional(),
  validatedAt: z.string().nullable().optional(),
  inputs: z.array(templateInputSchema),
  lines: z.array(templateLineSchema),
  completeness: completenessSchema,
});
export type Template = z.infer<typeof templateSchema>;

export const templateDraftLineSchema = z.object({
  productId: z.string(),
  quantity: z.number().int().min(1).max(1000000),
  tier: z.enum(["essential", "recommended", "optional"]).optional(),
});
export type TemplateDraftLine = z.infer<typeof templateDraftLineSchema>;

export const templateDraftWriteSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  description: z.string().max(500).optional(),
  note: z.string().max(500).optional(),
  values: z.object({}).optional(),
  lines: z.array(templateDraftLineSchema).optional(),
});
export type TemplateDraftWrite = z.infer<typeof templateDraftWriteSchema>;

export const quoteSchema = z.object({
  id: z.string(),
  status: quoteStatusSchema,
  labourMode: labourModeSchema,
  breakdown: feeBreakdownSchema,
  lockedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
});
export type Quote = z.infer<typeof quoteSchema>;

export const orderSummarySchema = z.object({
  id: z.string(),
  orderRef: z.string(),
  state: orderStateSchema,
  totalCents: centsSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type OrderSummary = z.infer<typeof orderSummarySchema>;

export const wishlistWriteSchema = z.object({
  productId: z.string().min(1).max(80),
  quantity: z.number().int().min(1).max(10000),
});
export type WishlistWrite = z.infer<typeof wishlistWriteSchema>;

export const wishlistItemSchema = z.object({
  productId: z.string(),
  name: z.string(),
  unit: z.string(),
  quantity: z.number().int(),
  unitPriceCents: centsSchema,
  lineCents: centsSchema,
  labourInLoan: z.boolean(),
});
export type WishlistItem = z.infer<typeof wishlistItemSchema>;

export const wishlistCheckSchema = z.object({
  items: z.array(wishlistItemSchema),
  breakdown: feeBreakdownSchema,
  monthlyCents: centsSchema,
  withinCreditRange: z.boolean(),
  disclaimer: z.string(),
});
export type WishlistCheck = z.infer<typeof wishlistCheckSchema>;

export const cashInvoiceSchema = z.object({
  id: z.string(),
  invoiceNumber: z.string(),
  status: z.enum(["issued", "paid", "void"]),
  subtotalCents: centsSchema,
  vatCents: centsSchema,
  totalCents: centsSchema,
  issuedAt: z.string(),
  dueAt: z.string(),
});
export type CashInvoice = z.infer<typeof cashInvoiceSchema>;

export const serviceQuoteRequestSchema = z.object({
  materialsCents: centsSchema,
  design: z.boolean(),
  approvals: z.boolean(),
  contingency: z.boolean(),
  labour: z.boolean(),
});
export type ServiceQuoteRequest = z.infer<typeof serviceQuoteRequestSchema>;

export const serviceQuoteSchema = z.object({
  id: z.string(),
  materialsCents: centsSchema,
  lowCents: centsSchema,
  highCents: centsSchema,
  status: z.enum(["draft", "sent", "quotation_read"]),
  quotation_filename: z.string().nullable().optional(),
  parsed_lines_json: z.string().nullable().optional(),
});
export type ServiceQuote = z.infer<typeof serviceQuoteSchema>;

export const quotationLineSchema = z.object({
  productId: z.string(),
  description: z.string(),
  quantity: z.number().int().min(1),
});
export type QuotationLine = z.infer<typeof quotationLineSchema>;

export const projectSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  ref: z.string(),
  phase: z.number().int().min(0).max(4),
  is_demo: z.number().int(),
});
export type ProjectSummary = z.infer<typeof projectSummarySchema>;

export const projectCreateSchema = z.object({
  name: z.string().max(120),
  ref: z.string().max(40),
  orderId: z.string().optional(),
  budget: z.array(z.array(z.string())).optional(),
});
export type ProjectCreate = z.infer<typeof projectCreateSchema>;

export const smallWorkSchema = z.object({
  id: z.string(),
  title: z.string(),
  town: z.string(),
  budget_cents: centsSchema,
  state: z.enum(["open", "awarded", "closed"]),
  canAward: z.boolean().optional(),
  bids: z.array(z.object({
    id: z.string().optional(),
    installer: z.string().optional(),
    amount_cents: centsSchema.optional(),
    days: z.number().int().optional(),
  })),
});
export type SmallWork = z.infer<typeof smallWorkSchema>;

export const maintenancePlanSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  price_cents: centsSchema,
  period: z.enum(["month", "quarter", "year"]),
  subscriptionStatus: z.enum(["active", "paused", "cancelled"]).nullable().optional(),
});
export type MaintenancePlan = z.infer<typeof maintenancePlanSchema>;

export const authEmailStartSchema = z.object({
  email: z.string().email().max(160),
});
export type AuthEmailStart = z.infer<typeof authEmailStartSchema>;

export const authEmailStartResponseSchema = z.object({
  ok: z.boolean(),
  expiresAt: z.string(),
  devToken: z.string().optional(),
});
export type AuthEmailStartResponse = z.infer<typeof authEmailStartResponseSchema>;

export const authEmailVerifySchema = z.object({
  token: z.string().min(20).max(200),
});
export type AuthEmailVerify = z.infer<typeof authEmailVerifySchema>;

export const authEmailVerifyResponseSchema = z.object({
  email: z.string().email(),
  verified: z.boolean(),
});
export type AuthEmailVerifyResponse = z.infer<typeof authEmailVerifyResponseSchema>;

export const invoiceImportLineInputSchema = z.object({
  description: z.string().max(200),
  quantity: z.number().int().min(1).max(100000),
  unitPriceCents: centsSchema.optional(),
  lineCents: centsSchema,
  productId: z.string().optional(),
});
export type InvoiceImportLineInput = z.infer<typeof invoiceImportLineInputSchema>;

export const invoiceImportRequestSchema = z.object({
  filename: z.string().max(200),
  invoiceNumber: z.string().max(80).optional(),
  invoiceDate: z.string().max(20).optional(),
  supplierName: z.string().max(120).optional(),
  customerEmail: z.string().email().optional(),
  customerName: z.string().max(120).optional(),
  totalCents: centsSchema.optional(),
  text: z.string().max(20000).optional(),
  lines: z.array(invoiceImportLineInputSchema).max(200).optional(),
});
export type InvoiceImportRequest = z.infer<typeof invoiceImportRequestSchema>;

export const invoiceImportCheckSchema = z.object({
  key: z.string(),
  label: z.string(),
  passed: z.boolean(),
  detail: z.string().optional(),
});
export type InvoiceImportCheck = z.infer<typeof invoiceImportCheckSchema>;

export const invoiceImportLineSchema = z.object({
  lineNo: z.number().int(),
  description: z.string(),
  quantity: z.number().int().min(1),
  unitPriceCents: centsSchema,
  lineCents: centsSchema,
  productId: z.string().nullable().optional(),
  productName: z.string().nullable().optional(),
  basePriceCents: z.number().int().nullable().optional(),
  matchStatus: z.enum(["matched", "included", "unmatched"]),
  included: z.boolean(),
});
export type InvoiceImportLine = z.infer<typeof invoiceImportLineSchema>;

export const invoiceImportSchema = z.object({
  id: z.string(),
  filename: z.string(),
  invoiceNumber: z.string().nullable().optional(),
  invoiceDate: z.string().nullable().optional(),
  supplierName: z.string().nullable().optional(),
  customerEmail: z.string().nullable().optional(),
  customerName: z.string().nullable().optional(),
  status: z.enum(["read", "confirmed", "rejected"]),
  invoiceTotalCents: centsSchema,
  csmsMaterialsCents: centsSchema,
  csmsTotalCents: centsSchema,
  labourMode: labourModeSchema.optional(),
  checks: z.array(invoiceImportCheckSchema),
  lines: z.array(invoiceImportLineSchema),
  orderId: z.string().nullable().optional(),
  orderRef: z.string().nullable().optional(),
  createdAt: z.string(),
  confirmedAt: z.string().nullable().optional(),
});
export type InvoiceImport = z.infer<typeof invoiceImportSchema>;

export const invoiceImportConfirmRequestSchema = z.object({
  labourMode: labourModeSchema,
  customerEmail: z.string().email().optional(),
  customerName: z.string().max(120).optional(),
  acceptPriceDifference: z.boolean().optional(),
  lines: z.array(invoiceImportLineInputSchema).max(200).optional(),
});
export type InvoiceImportConfirmRequest = z.infer<typeof invoiceImportConfirmRequestSchema>;

export const supplierSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  tagline: z.string().optional(),
  description: z.string().optional(),
  logoKey: z.string().optional(),
  productCount: z.number().int(),
});
export type SupplierSummary = z.infer<typeof supplierSummarySchema>;

export const supplierContentSchema = z.object({
  id: z.string(),
  supplierId: z.string(),
  supplierName: z.string().optional(),
  headline: z.string(),
  body: z.string(),
  status: z.enum(["pending", "approved", "rejected"]),
  submittedBy: z.string().optional(),
  reviewedBy: z.string().optional(),
  reviewNote: z.string().optional(),
  createdAt: z.string(),
  reviewedAt: z.string().optional(),
});
export type SupplierContent = z.infer<typeof supplierContentSchema>;

export const supplierPageSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  tagline: z.string().optional(),
  description: z.string().optional(),
  logoKey: z.string().optional(),
  websiteUrl: z.string().optional(),
  productCount: z.number().int(),
  products: z.array(productSchema),
  content: supplierContentSchema.optional(),
});
export type SupplierPage = z.infer<typeof supplierPageSchema>;

export const supplierContentInputSchema = z.object({
  headline: z.string().min(3).max(120),
  body: z.string().min(10).max(2000),
});
export type SupplierContentInput = z.infer<typeof supplierContentInputSchema>;

export const supplierContentReviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().max(500).optional(),
});
export type SupplierContentReview = z.infer<typeof supplierContentReviewSchema>;

export const supplierPublicationSchema = z.object({
  status: z.enum(["draft", "published"]),
});
export type SupplierPublication = z.infer<typeof supplierPublicationSchema>;

export const supplierApplicationInputSchema = z.object({
  legalName: z.string().min(2).max(160),
  tradingName: z.string().max(160).optional(),
  regNumber: z.string().min(4).max(40),
  vatNumber: z.string().max(20).optional(),
  contactName: z.string().min(2).max(120),
  contactEmail: z.string().email().max(160),
  contactMobile: z.string().min(10).max(20),
  address: z.string().max(500).optional(),
  categories: z.string().max(300).optional(),
  orderChannel: z.enum(["email", "whatsapp", "portal"]),
  orderContact: z.string().max(160).optional(),
  websiteUrl: z.string().max(300).optional(),
});
export type SupplierApplicationInput = z.infer<typeof supplierApplicationInputSchema>;

export const supplierAgreementSignSchema = z.object({
  signatureName: z.string().min(2).max(120),
  agreementVersion: z.enum(["supplier-agreement-v1"]),
  accepted: z.boolean(),
});
export type SupplierAgreementSign = z.infer<typeof supplierAgreementSignSchema>;

export const supplierBankDetailsSchema = z.object({
  accountHolder: z.string().min(2).max(120),
  bankName: z.string().min(2).max(80),
  accountNumber: z.string(),
  branchCode: z.string(),
  accountType: z.enum(["cheque", "savings", "business"]),
  proofReference: z.string().min(2).max(120),
});
export type SupplierBankDetails = z.infer<typeof supplierBankDetailsSchema>;

export const supplierBankVerificationSchema = z.object({
  decision: z.enum(["verify", "reject"]),
  reference: z.string().max(120).optional(),
  note: z.string().max(500).optional(),
});
export type SupplierBankVerification = z.infer<typeof supplierBankVerificationSchema>;

export const supplierApplicationReviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().max(500).optional(),
});
export type SupplierApplicationReview = z.infer<typeof supplierApplicationReviewSchema>;

export const supplierStatusUpdateSchema = z.object({
  status: z.enum(["onboarding", "active", "suspended", "ended"]),
});
export type SupplierStatusUpdate = z.infer<typeof supplierStatusUpdateSchema>;

export const supplierAdminSchema = z.object({
  id: z.string(),
  legalName: z.string(),
  status: z.string(),
  slug: z.string().optional(),
  publicName: z.string().optional(),
  publicStatus: z.string(),
  orderChannel: z.string().optional(),
  bankVerifiedAt: z.string().optional(),
  productCount: z.number().int().optional(),
  pendingContent: z.number().int().optional(),
});
export type SupplierAdmin = z.infer<typeof supplierAdminSchema>;

export const portalLinkSchema = z.object({
  portalUrl: z.string(),
  lenderRef: z.string(),
  expiresAt: z.string().optional(),
  state: loanStateSchema,
});
export type PortalLink = z.infer<typeof portalLinkSchema>;

export const CREATOR_MODE_VALUES = ["voucher", "cash"] as const;
export type CreatorMode = (typeof CREATOR_MODE_VALUES)[number];
export const creatorModeSchema = z.enum(CREATOR_MODE_VALUES);

export const CREATOR_STATUS_VALUES = ["pending", "active", "suspended"] as const;
export type CreatorStatus = (typeof CREATOR_STATUS_VALUES)[number];
export const creatorStatusSchema = z.enum(CREATOR_STATUS_VALUES);

export const EARNING_STATUS_VALUES = ["pending", "confirmed", "paid"] as const;
export type EarningStatus = (typeof EARNING_STATUS_VALUES)[number];
export const earningStatusSchema = z.enum(EARNING_STATUS_VALUES);

export const creatorLinkSchema = z.object({
  id: z.string(),
  code: z.string(),
  label: z.string(),
  destinationPath: z.string(),
  active: z.boolean(),
  clicks: z.number().int(),
});
export type CreatorLink = z.infer<typeof creatorLinkSchema>;

export const creatorShowcaseSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  totalCents: centsSchema,
});
export type CreatorShowcase = z.infer<typeof creatorShowcaseSchema>;

export const creatorSchema = z.object({
  id: z.string(),
  handle: z.string(),
  displayName: z.string(),
  bio: z.string().optional(),
  mode: creatorModeSchema,
  status: creatorStatusSchema,
  rateBp: z.number().int(),
  followers: z.number().int(),
  following: z.boolean(),
  links: z.array(creatorLinkSchema),
  showcases: z.array(creatorShowcaseSchema),
});
export type Creator = z.infer<typeof creatorSchema>;

export const creatorApplicationSchema = z.object({
  handle: z.string().min(3).max(30),
  displayName: z.string().min(2).max(80),
  bio: z.string().max(600).optional(),
  mode: creatorModeSchema,
});
export type CreatorApplication = z.infer<typeof creatorApplicationSchema>;

export const creatorLinkWriteSchema = z.object({
  label: z.string().min(2).max(80),
  destinationPath: z.string().min(1).max(200),
});
export type CreatorLinkWrite = z.infer<typeof creatorLinkWriteSchema>;

export const creatorEarningSchema = z.object({
  id: z.string(),
  creatorId: z.string(),
  orderRef: z.string(),
  basisCents: centsSchema,
  rateBp: z.number().int(),
  amountCents: centsSchema,
  status: earningStatusSchema,
  createdAt: z.string(),
  confirmedAt: z.string().optional(),
  paidAt: z.string().optional(),
});
export type CreatorEarning = z.infer<typeof creatorEarningSchema>;

export const creatorDashboardSchema = z.object({
  creator: creatorSchema,
  links: z.array(creatorLinkSchema),
  earnings: z.array(creatorEarningSchema),
  totals: z.object({
    pendingCents: centsSchema,
    confirmedCents: centsSchema,
    paidCents: centsSchema,
  }),
});
export type CreatorDashboard = z.infer<typeof creatorDashboardSchema>;

export const creatorAdminRowSchema = z.object({
  id: z.string(),
  handle: z.string(),
  displayName: z.string(),
  mode: creatorModeSchema,
  status: creatorStatusSchema,
  rateBp: z.number().int(),
  followers: z.number().int(),
  pendingCents: centsSchema,
  confirmedCents: centsSchema,
  paidCents: centsSchema,
  bankLast4: z.string().optional(),
  bankVerified: z.boolean().optional(),
  bankCoolingOffUntil: z.string().optional(),
});
export type CreatorAdminRow = z.infer<typeof creatorAdminRowSchema>;

export const creatorBankAccountWriteSchema = z.object({
  accountHolder: z.string().min(2).max(80),
  bankName: z.string().min(2).max(80),
  branchCode: z.string(),
  accountNumber: z.string(),
});
export type CreatorBankAccountWrite = z.infer<typeof creatorBankAccountWriteSchema>;

export const creatorBankAccountSchema = z.object({
  accountHolder: z.string(),
  bankName: z.string(),
  branchCode: z.string(),
  last4: z.string(),
  verified: z.boolean(),
  coolingOffUntil: z.string(),
  verifiedAt: z.string().optional(),
});
export type CreatorBankAccount = z.infer<typeof creatorBankAccountSchema>;

export const creatorStatementSchema = z.object({
  period: z.string(),
  confirmedCents: centsSchema,
  paidCents: centsSchema,
  awaitingPayoutCents: centsSchema,
  payoutDueBy: z.string(),
  payoutStatus: z.string().optional(),
});
export type CreatorStatement = z.infer<typeof creatorStatementSchema>;

export const creatorStatementsSchema = z.object({
  items: z.array(creatorStatementSchema),
  bank: creatorBankAccountSchema.optional(),
});
export type CreatorStatements = z.infer<typeof creatorStatementsSchema>;

export const creatorPayoutSchema = z.object({
  id: z.string(),
  creatorId: z.string(),
  creatorHandle: z.string(),
  amountCents: centsSchema,
  periodStart: z.string(),
  periodEnd: z.string(),
  status: z.enum(["prepared", "approved", "paid", "cancelled"]),
  preparedBy: z.string(),
  approvedBy: z.string().optional(),
  paidBy: z.string().optional(),
  paymentReference: z.string().optional(),
  preparedAt: z.string(),
  approvedAt: z.string().optional(),
  paidAt: z.string().optional(),
  dueBy: z.string(),
});
export type CreatorPayout = z.infer<typeof creatorPayoutSchema>;

export const creatorPayoutPrepareSchema = z.object({
  creatorId: z.string(),
  periodStart: z.string(),
  periodEnd: z.string(),
});
export type CreatorPayoutPrepare = z.infer<typeof creatorPayoutPrepareSchema>;

export const creatorPayoutPaySchema = z.object({
  paymentReference: z.string().min(3).max(80),
});
export type CreatorPayoutPay = z.infer<typeof creatorPayoutPaySchema>;

export const creatorStatusWriteSchema = z.object({
  status: creatorStatusSchema,
});
export type CreatorStatusWrite = z.infer<typeof creatorStatusWriteSchema>;

export const caseStudySchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  challenge: z.string().nullable().optional(),
  solution: z.string().nullable().optional(),
  outcome: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  completedOn: z.string().nullable().optional(),
  budgetCents: z.number().int().nullable().optional(),
  ownerName: z.string(),
  consentStatus: z.enum(["pending", "granted", "withdrawn"]),
  publishedAt: z.string(),
});
export type CaseStudy = z.infer<typeof caseStudySchema>;

export const caseStudyWriteSchema = z.object({
  title: z.string().min(4).max(120),
  summary: z.string().min(20).max(600),
  ownerName: z.string().min(2).max(120),
  projectId: z.string().optional(),
  location: z.string().max(120).optional(),
  completedOn: z.string().optional(),
  budgetCents: z.number().int().min(0).optional(),
  challenge: z.string().max(2000).optional(),
  solution: z.string().max(2000).optional(),
  outcome: z.string().max(2000).optional(),
});
export type CaseStudyWrite = z.infer<typeof caseStudyWriteSchema>;

export const caseStudyConsentWriteSchema = z.object({
  status: z.enum(["granted", "withdrawn"]),
  reference: z.string().optional(),
});
export type CaseStudyConsentWrite = z.infer<typeof caseStudyConsentWriteSchema>;
