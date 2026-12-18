import type { MockScenario } from "@csms/lender-port";
import type { SessionClaims } from "@csms/shared/auth";

export interface Env {
  DB: D1Database;
  ASSETS?: R2Bucket;
  KV?: KVNamespace;
  LENDER?: "mock" | "nedbank";
  LENDER_SCENARIO?: MockScenario;
  SESSION_SECRET?: string;
  ENVIRONMENT?: string;
  NEDBANK_CLIENT_ID?: string;
  NEDBANK_CLIENT_SECRET?: string;
  RESEND_API_KEY?: string;
}

export interface AppVariables {
  requestId: string;
  claims?: SessionClaims;
}

export type AppBindings = { Bindings: Env; Variables: AppVariables };
