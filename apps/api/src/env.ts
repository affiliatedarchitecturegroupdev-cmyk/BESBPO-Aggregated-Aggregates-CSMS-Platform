import type { MockScenario } from "@csms/lender-port";
import type { SessionClaims } from "@csms/shared/auth";

export interface Env {
  DB: D1Database;
  ASSETS?: R2Bucket;
  KV?: KVNamespace;
  LENDER?: "mock" | "nedbank" | "portal";
  LENDER_SCENARIO?: MockScenario;
  SESSION_SECRET?: string;
  PAYOUT_SECRET?: string;
  ENVIRONMENT?: string;
  NEDBANK_CLIENT_ID?: string;
  NEDBANK_CLIENT_SECRET?: string;
  NEDBANK_PORTAL_BASE_URL?: string;
  PUBLIC_WEB_URL?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_TEMPLATES_APPROVED?: string;
}

export interface AppVariables {
  requestId: string;
  claims?: SessionClaims;
}

export type AppBindings = { Bindings: Env; Variables: AppVariables };
