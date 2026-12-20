import { DEFAULT_UNWIND_POLICY, type UnwindPolicy } from "@csms/domain";
import { readSetting } from "./db.ts";

const isNonNegativeInteger = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;

/** Reads the management-owned policy; sample defaults apply until management saves one. */
export async function readUnwindPolicy(db: D1Database): Promise<UnwindPolicy> {
  const stored = await readSetting<Partial<UnwindPolicy>>(db, "unwind_policy");
  const penaltyCents = isNonNegativeInteger(stored?.penaltyCents) ? stored.penaltyCents : DEFAULT_UNWIND_POLICY.penaltyCents;
  const min =
    isNonNegativeInteger(stored?.handlingMinPercent) && stored.handlingMinPercent <= 100
      ? stored.handlingMinPercent
      : DEFAULT_UNWIND_POLICY.handlingMinPercent;
  const max =
    isNonNegativeInteger(stored?.handlingMaxPercent) && stored.handlingMaxPercent <= 100
      ? stored.handlingMaxPercent
      : DEFAULT_UNWIND_POLICY.handlingMaxPercent;
  const resaleMaxPercent =
    isNonNegativeInteger(stored?.resaleMaxPercent) && stored.resaleMaxPercent <= 100
      ? stored.resaleMaxPercent
      : DEFAULT_UNWIND_POLICY.resaleMaxPercent;
  return {
    penaltyCents,
    handlingMinPercent: Math.min(min, max),
    handlingMaxPercent: Math.max(min, max),
    resaleMaxPercent,
  };
}
