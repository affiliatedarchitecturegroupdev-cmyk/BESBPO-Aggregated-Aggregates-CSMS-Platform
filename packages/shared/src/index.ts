/**
 * Contract types and validators shared by the API, storefront and console.
 * Schemas are generated from docs/specs/openapi.yaml; run `pnpm schemas:generate`
 * after changing the contract. Money is always integer cents.
 */
import type { ZodType } from "zod";
import type { ErrorCode, ErrorEnvelope } from "./generated/openapi.ts";

export type {
  Address as AddressInput,
  FeeBreakdown as FeeBreakdownDto,
  LoanState as LoanStateName,
  OrderState as OrderStateName,
  PricedLine as PricedLineDto,
  PriceLine as PriceLineInput,
  Product as ProductDto,
  Quote as QuoteDto,
  UnwindInput as UnwindInputDto,
} from "./generated/openapi.ts";
export * from "./generated/openapi.ts";
export {
  ERROR_CODE_VALUES as ERROR_CODES,
  LOAN_STATE_VALUES as LOAN_STATES,
  ORDER_STATE_VALUES as ORDER_STATES,
  STAFF_ROLE_VALUES as ROLES,
  staffRoleSchema as roleSchema,
  transitionRequestSchema as transitionSchema,
} from "./generated/openapi.ts";

export const errorEnvelope = (code: ErrorCode, message?: string, reference?: string): ErrorEnvelope => ({
  error: { code, ...(message ? { message } : {}), ...(reference ? { reference } : {}) },
});

/** Parse untrusted input, returning the first issue in a stable, log-safe shape. */
export function parse<T>(schema: ZodType<T>, value: unknown): { ok: true; value: T } | { ok: false; message: string } {
  const r = schema.safeParse(value);
  if (r.success) return { ok: true, value: r.data };
  const issue = r.error.issues[0];
  const path = issue?.path.join(".") || "body";
  return { ok: false, message: `${path}: ${issue?.message ?? "invalid"}` };
}
