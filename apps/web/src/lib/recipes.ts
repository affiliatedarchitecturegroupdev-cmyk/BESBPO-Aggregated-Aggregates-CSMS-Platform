import { bundles, fixture } from "./catalogue.ts";

interface Recipe {
  primary: string;
  quantity: number;
  deps: [string, number][];
}

/** Bundle recipes from the master pack prototype. Quantities are fixed sample quantities. */
const recipes: Record<string, Recipe> = {
  tiling: {
    primary: "tile",
    quantity: 16,
    deps: [
      ["adh", 4],
      ["grout", 10],
      ["spacer", 10],
    ],
  },
  roofing: {
    primary: "ibr",
    quantity: 30,
    deps: [
      ["timber", 2],
      ["screws", 5],
    ],
  },
  paving: { primary: "paver", quantity: 42, deps: [["bedsand", 20]] },
  painting: { primary: "paint", quantity: 6, deps: [["roller", 2]] },
};

export interface BundleLine {
  productId: string;
  name: string;
  quantity: number;
  labourInLoan: boolean;
}

export function bundleLines(bundleId: string): BundleLine[] {
  const bundle = bundles.find((item) => item.id === bundleId);
  if (!bundle) return [];
  const lines: BundleLine[] = [];
  for (const key of bundle.components) {
    const recipe = recipes[key];
    if (!recipe) continue;
    for (const [productId, quantity] of [[recipe.primary, recipe.quantity] as [string, number], ...recipe.deps]) {
      const product = fixture.products.find((item) => item.id === productId);
      if (!product) continue;
      const existing = lines.find((line) => line.productId === productId);
      if (existing) existing.quantity += quantity;
      else lines.push({ productId, name: product.name, quantity, labourInLoan: true });
    }
  }
  return lines;
}
