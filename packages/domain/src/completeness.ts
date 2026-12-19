export type CompletenessTier = "essential" | "recommended" | "optional";

export interface TemplateInput {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

export interface TemplateLine {
  productId: string;
  quantity: number;
  tier: CompletenessTier;
  zone: string;
  reason: string;
}

export interface TemplateDefinition {
  id: string;
  name: string;
  description: string;
  inputs: TemplateInput[];
  build: (values: Record<string, number>) => TemplateLine[];
}

const input = (values: Record<string, number>, key: string, fallback: number, min: number, max: number): number => {
  const value = Number(values[key]);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
};
const ceil = Math.ceil;

const roof: TemplateDefinition = {
  id: "roof",
  name: "Roof replacement",
  description: "IBR sheets, purlins, screws and ridge for a pitched roof.",
  inputs: [{ key: "n", label: "IBR sheets", unit: "sheet", min: 1, max: 500, step: 1, value: 40 }],
  build: (values) => {
    const n = input(values, "n", 40, 1, 500);
    return [
      { productId: "ibr", quantity: n, tier: "essential", zone: "Roof", reason: "Roof cover" },
      { productId: "timber", quantity: ceil(n * 1.25), tier: "essential", zone: "Roof", reason: "Purlins at 1.25 lengths per sheet" },
      { productId: "screws", quantity: ceil(n / 6), tier: "essential", zone: "Roof", reason: "Fixings" },
      { productId: "ridge", quantity: ceil(n / 10), tier: "essential", zone: "Roof", reason: "Ridge closure" },
      { productId: "fascia", quantity: ceil(n / 5), tier: "recommended", zone: "Roof", reason: "Edge finish" },
      { productId: "gutter", quantity: ceil(n / 4), tier: "recommended", zone: "Roof", reason: "Rainwater away from the wall" },
      { productId: "insul", quantity: ceil((n * 4.1) / 14), tier: "optional", zone: "Roof", reason: "Heat and condensation control" },
    ];
  },
};

const paving: TemplateDefinition = {
  id: "paving",
  name: "Paving",
  description: "Pavers, bedding sand, edging and membrane for a driveway or patio.",
  inputs: [{ key: "a", label: "Area", unit: "m²", min: 1, max: 2000, step: 1, value: 40 }],
  build: (values) => {
    const a = input(values, "a", 40, 1, 2000);
    return [
      { productId: "paver", quantity: ceil(a * 1.05), tier: "essential", zone: "Paving", reason: "Five percent cutting allowance" },
      { productId: "bedsand", quantity: ceil(a * 0.05), tier: "essential", zone: "Paving", reason: "Bedding layer" },
      { productId: "edging", quantity: ceil(4 * Math.sqrt(a)), tier: "recommended", zone: "Paving", reason: "Edge restraint" },
      { productId: "geo", quantity: ceil(a / 50), tier: "recommended", zone: "Paving", reason: "Weed membrane" },
      { productId: "cement", quantity: ceil(a / 5), tier: "optional", zone: "Paving", reason: "Edge bedding" },
    ];
  },
};

const wall: TemplateDefinition = {
  id: "wall",
  name: "Boundary wall and gate",
  description: "Brickwork, mortar, reinforcing and a gate for a boundary wall.",
  inputs: [{ key: "l", label: "Length", unit: "m", min: 1, max: 300, step: 1, value: 30 }],
  build: (values) => {
    const l = input(values, "l", 30, 1, 300);
    const bricks = Math.round((l * 1.8 * 110) / 100) * 100;
    return [
      { productId: "brick", quantity: bricks, tier: "essential", zone: "Walls", reason: "Single skin, 1.8 m high" },
      { productId: "cement", quantity: ceil(bricks / 160), tier: "essential", zone: "Walls", reason: "Mortar" },
      { productId: "sand", quantity: ceil(bricks / 1000), tier: "essential", zone: "Walls", reason: "Mortar sand" },
      { productId: "mix", quantity: ceil(l * 0.1), tier: "essential", zone: "Foundation", reason: "Strip footing" },
      { productId: "rebar", quantity: ceil(l * 0.5), tier: "essential", zone: "Foundation", reason: "Footing reinforcement" },
      { productId: "gate", quantity: 1, tier: "recommended", zone: "Access", reason: "Vehicle and pedestrian access" },
      { productId: "paint", quantity: ceil(l / 10), tier: "optional", zone: "Finishes", reason: "Weather coating" },
    ];
  },
};

const bath: TemplateDefinition = {
  id: "bath",
  name: "Bathroom",
  description: "Tiling, sanitaryware and finishes for a bathroom.",
  inputs: [{ key: "a", label: "Floor area", unit: "m²", min: 1, max: 100, step: 0.5, value: 5 }],
  build: (values) => {
    const a = input(values, "a", 5, 1, 100);
    return [
      { productId: "tile", quantity: ceil(a * 1.1), tier: "essential", zone: "Finishes", reason: "Floor tiling with waste" },
      { productId: "adh", quantity: ceil(a / 4), tier: "essential", zone: "Finishes", reason: "Tile adhesive" },
      { productId: "grout", quantity: ceil(a / 10), tier: "essential", zone: "Finishes", reason: "Grout" },
      { productId: "toilet", quantity: 1, tier: "essential", zone: "Sanitaryware", reason: "WC" },
      { productId: "basin", quantity: 1, tier: "essential", zone: "Sanitaryware", reason: "Basin" },
      { productId: "tap", quantity: 1, tier: "essential", zone: "Sanitaryware", reason: "Basin tap" },
      { productId: "shower", quantity: 1, tier: "recommended", zone: "Sanitaryware", reason: "Shower" },
      { productId: "vanity", quantity: 1, tier: "recommended", zone: "Sanitaryware", reason: "Storage" },
      { productId: "paint", quantity: 1, tier: "recommended", zone: "Finishes", reason: "Moisture-resistant paint" },
      { productId: "roller", quantity: 1, tier: "optional", zone: "Finishes", reason: "Application kit" },
    ];
  },
};

const kitchen: TemplateDefinition = {
  id: "kit",
  name: "Kitchen",
  description: "Cabinets, worktop, sink, splashback and appliance allowance.",
  inputs: [{ key: "l", label: "Cabinet run", unit: "m", min: 1, max: 30, step: 0.5, value: 4 }],
  build: (values) => {
    const l = input(values, "l", 4, 1, 30);
    return [
      { productId: "cab", quantity: l, tier: "essential", zone: "Cabinets", reason: "Base and wall units" },
      { productId: "ctop", quantity: l, tier: "essential", zone: "Cabinets", reason: "Worktop" },
      { productId: "sink", quantity: 1, tier: "essential", zone: "Cabinets", reason: "Sink" },
      { productId: "tile", quantity: 12, tier: "recommended", zone: "Finishes", reason: "Splashback" },
      { productId: "adh", quantity: 3, tier: "recommended", zone: "Finishes", reason: "Splashback adhesive" },
      { productId: "hob", quantity: 1, tier: "recommended", zone: "Appliances", reason: "Cooking" },
      { productId: "extr", quantity: 1, tier: "recommended", zone: "Appliances", reason: "Extraction" },
      { productId: "paint", quantity: 1, tier: "optional", zone: "Finishes", reason: "Finish" },
      { productId: "dish", quantity: 1, tier: "optional", zone: "Appliances", reason: "Dishwasher" },
    ];
  },
};

const solar: TemplateDefinition = {
  id: "solar",
  name: "Solar and backup power",
  description: "Panels, inverter, mounting and battery backup.",
  inputs: [{ key: "n", label: "Panels", unit: "panel", min: 1, max: 100, step: 1, value: 8 }],
  build: (values) => {
    const n = input(values, "n", 8, 1, 100);
    return [
      { productId: "panel", quantity: n, tier: "essential", zone: "Generation", reason: "Solar panels" },
      { productId: "inv", quantity: 1, tier: "essential", zone: "Conversion", reason: "Inverter" },
      { productId: "mount", quantity: ceil(n / 6), tier: "essential", zone: "Mounting", reason: "Roof mounting" },
      { productId: "scable", quantity: 1, tier: "essential", zone: "Wiring", reason: "Solar cable" },
      { productId: "dcb", quantity: 1, tier: "essential", zone: "Wiring", reason: "DC protection" },
      { productId: "batt", quantity: 1, tier: "recommended", zone: "Storage", reason: "Backup battery" },
      { productId: "ups", quantity: 1, tier: "optional", zone: "Backup", reason: "Uninterrupted supply" },
      { productId: "gen", quantity: 1, tier: "optional", zone: "Backup", reason: "Generator backup" },
    ];
  },
};

const extension: TemplateDefinition = {
  id: "ext",
  name: "Room extension",
  description: "Foundations, walls, roof, openings and finishes for an extra room.",
  inputs: [{ key: "a", label: "Floor area", unit: "m²", min: 4, max: 500, step: 1, value: 20 }],
  build: (values) => {
    const a = input(values, "a", 20, 4, 500);
    return [
      { productId: "mix", quantity: ceil(a * 0.12), tier: "essential", zone: "Foundation", reason: "Concrete" },
      { productId: "rebar", quantity: ceil(a * 0.8), tier: "essential", zone: "Foundation", reason: "Reinforcement" },
      { productId: "brick", quantity: Math.round((a * 110) / 100) * 100, tier: "essential", zone: "Walls", reason: "Brickwork" },
      { productId: "cement", quantity: ceil((a * 110) / 160), tier: "essential", zone: "Walls", reason: "Mortar" },
      { productId: "sand", quantity: ceil(a * 0.55), tier: "essential", zone: "Walls", reason: "Mortar sand" },
      { productId: "ibr", quantity: ceil(a / 3.2), tier: "essential", zone: "Roof", reason: "Roof cover" },
      { productId: "timber", quantity: ceil(a / 2.5), tier: "essential", zone: "Roof", reason: "Purlins" },
      { productId: "screws", quantity: ceil(a / 8), tier: "essential", zone: "Roof", reason: "Fixings" },
      { productId: "win", quantity: ceil(a / 10), tier: "essential", zone: "Openings", reason: "Windows" },
      { productId: "edoor", quantity: 1, tier: "essential", zone: "Openings", reason: "Entrance door" },
      { productId: "idoor", quantity: 1, tier: "recommended", zone: "Openings", reason: "Internal door" },
      { productId: "paint", quantity: ceil(a / 20), tier: "recommended", zone: "Finishes", reason: "Paint" },
      { productId: "insul", quantity: ceil(a / 14), tier: "optional", zone: "Roof", reason: "Ceiling insulation" },
    ];
  },
};

export const templateDefinitions: readonly TemplateDefinition[] = [roof, paving, wall, bath, kitchen, solar, extension];

export const getTemplate = (id: string): TemplateDefinition | undefined => templateDefinitions.find((template) => template.id === id);

export interface TemplatePlan {
  template: TemplateDefinition;
  inputs: Record<string, number>;
  lines: TemplateLine[];
  completeness: {
    percent: number;
    essential: { selected: number; total: number };
    recommended: { selected: number; total: number };
    optional: { selected: number; total: number };
  };
}

const defaultValues = (template: TemplateDefinition): Record<string, number> =>
  Object.fromEntries(template.inputs.map((item) => [item.key, item.value]));

export function scoreTemplate(lines: readonly TemplateLine[]): TemplatePlan["completeness"] {
  const count = (tier: CompletenessTier) => lines.filter((line) => line.tier === tier).length;
  const essential = count("essential");
  const recommended = count("recommended");
  return {
    percent: 100,
    essential: { selected: essential, total: essential },
    recommended: { selected: recommended, total: recommended },
    optional: { selected: 0, total: count("optional") },
  };
}

export function planTemplate(id: string, values: Record<string, number> = {}): TemplatePlan | null {
  const template = getTemplate(id);
  if (!template) return null;
  const merged = { ...defaultValues(template), ...values };
  const inputs = Object.fromEntries(template.inputs.map((item) => [item.key, input(merged, item.key, item.value, item.min, item.max)]));
  const lines = template.build(inputs);
  return { template, inputs, lines, completeness: scoreTemplate(lines) };
}
