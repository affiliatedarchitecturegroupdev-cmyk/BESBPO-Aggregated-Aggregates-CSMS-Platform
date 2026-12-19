import { type CompletenessTier, planTemplate, scoreTemplate, type TemplatePlan } from "@csms/domain";

export interface StoredTemplateLine {
  productId: string;
  quantity: number;
  tier?: CompletenessTier;
}

export interface StoredTemplate {
  name?: string;
  description?: string;
  values?: Record<string, number>;
  lines?: StoredTemplateLine[];
  note?: string;
  updatedAt?: string;
}

const TIERS: readonly CompletenessTier[] = ["essential", "recommended", "optional"];

export const readStored = (json: string | null | undefined): StoredTemplate => {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as StoredTemplate;
  } catch {
    return {};
  }
};

const bounded = (value: unknown, min: number, max: number, fallback: number): number => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
};

/** Apply a saved builder draft on top of the domain formula. Unknown lines are ignored. */
export function planWithStore(id: string, queryValues: Record<string, number>, stored: StoredTemplate): TemplatePlan | null {
  const plan = planTemplate(id, { ...(stored.values ?? {}), ...queryValues });
  if (!plan) return null;
  const lines = stored.lines?.length
    ? plan.lines.map((line) => {
        const override = stored.lines?.find((item) => item.productId === line.productId);
        if (!override) return line;
        const quantity = Math.round(bounded(override.quantity, 1, 1_000_000, line.quantity));
        return { ...line, quantity, tier: override.tier && TIERS.includes(override.tier) ? override.tier : line.tier };
      })
    : plan.lines;
  return {
    ...plan,
    template: {
      ...plan.template,
      name: stored.name?.trim() || plan.template.name,
      description: stored.description?.trim() || plan.template.description,
    },
    lines,
    completeness: scoreTemplate(lines),
  };
}

export interface BuilderInput {
  name?: string;
  description?: string;
  values?: Record<string, number>;
  lines?: StoredTemplateLine[];
  note?: string;
}

/** Validate a builder payload against the template formula, so the console cannot invent products. */
export function parseBuilderInput(plan: TemplatePlan, body: unknown): { ok: true; value: BuilderInput } | { ok: false; message: string } {
  if (!body || typeof body !== "object") return { ok: false, message: "a JSON object is required" };
  const raw = body as Record<string, unknown>;
  const value: BuilderInput = {};

  if (raw.name !== undefined) {
    if (typeof raw.name !== "string" || raw.name.trim().length < 2 || raw.name.length > 120) {
      return { ok: false, message: "name must be 2 to 120 characters" };
    }
    value.name = raw.name.trim();
  }
  if (raw.description !== undefined) {
    if (typeof raw.description !== "string" || raw.description.length > 500) {
      return { ok: false, message: "description must be 500 characters or fewer" };
    }
    value.description = raw.description.trim();
  }
  if (raw.note !== undefined) {
    if (typeof raw.note !== "string" || raw.note.length > 500) return { ok: false, message: "note must be 500 characters or fewer" };
    value.note = raw.note.trim();
  }

  if (raw.values !== undefined) {
    if (!raw.values || typeof raw.values !== "object" || Array.isArray(raw.values)) {
      return { ok: false, message: "values must be an object" };
    }
    const values: Record<string, number> = {};
    for (const input of plan.template.inputs) {
      const candidate = (raw.values as Record<string, unknown>)[input.key];
      if (candidate === undefined) continue;
      if (typeof candidate !== "number" || !Number.isFinite(candidate)) {
        return { ok: false, message: `values.${input.key} must be a number` };
      }
      if (candidate < input.min || candidate > input.max) {
        return { ok: false, message: `values.${input.key} must be between ${input.min} and ${input.max}` };
      }
      values[input.key] = candidate;
    }
    const unknown = Object.keys(raw.values as Record<string, unknown>).filter(
      (key) => !plan.template.inputs.some((input) => input.key === key),
    );
    if (unknown.length > 0) return { ok: false, message: `unknown inputs: ${unknown.join(", ")}` };
    value.values = values;
  }

  if (raw.lines !== undefined) {
    if (!Array.isArray(raw.lines)) return { ok: false, message: "lines must be an array" };
    const base = new Map(plan.lines.map((line) => [line.productId, line]));
    const seen = new Set<string>();
    const lines: StoredTemplateLine[] = [];
    for (const candidate of raw.lines) {
      if (!candidate || typeof candidate !== "object") return { ok: false, message: "each line must be an object" };
      const line = candidate as Record<string, unknown>;
      if (typeof line.productId !== "string" || !base.has(line.productId)) {
        return { ok: false, message: "line productId must be one of the template products" };
      }
      if (seen.has(line.productId)) return { ok: false, message: `duplicate line ${line.productId}` };
      seen.add(line.productId);
      if (typeof line.quantity !== "number" || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 1_000_000) {
        return { ok: false, message: `line ${line.productId} needs a whole quantity from 1 to 1,000,000` };
      }
      if (line.tier !== undefined && (typeof line.tier !== "string" || !TIERS.includes(line.tier as CompletenessTier))) {
        return { ok: false, message: `line ${line.productId} has an unknown tier` };
      }
      lines.push({
        productId: line.productId,
        quantity: line.quantity,
        ...(line.tier ? { tier: line.tier as CompletenessTier } : {}),
      });
    }
    value.lines = lines;
  }

  return { ok: true, value };
}
