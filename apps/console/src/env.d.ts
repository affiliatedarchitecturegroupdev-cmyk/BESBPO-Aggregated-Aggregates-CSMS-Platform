/// <reference types="astro/client" />
import type { SessionClaims } from "@csms/shared/auth";

declare global {
  namespace App {
    interface Locals {
      staff: SessionClaims;
    }
  }
}
