import { INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS, planTemplate, templateDefinitions } from "@csms/domain";

export { INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS };

import { applyUplift, computeFees, DEFAULT_CONFIG, indicativeInstalmentCents } from "@csms/fee-engine";
import fixtureJson from "../data/catalogue.json";
import { api, assetUrl } from "./api.ts";

export interface SpecRow {
  label: string;
  value: string;
}
export interface ProductReview {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  createdAt: string;
}
export interface Product {
  id: string;
  name: string;
  className: string;
  department: string;
  brand: string;
  spec: string | null;
  unit: string;
  step: number;
  priceCents: number;
  heavy: boolean;
  pargoEligible: boolean;
  specs: SpecRow[];
  related: string[];
  imageUrl: string | null;
  reviews?: ProductReview[];
  ratingAverage?: number | null;
  ratingCount?: number;
}

interface Fixture {
  sample: boolean;
  note: string;
  departments: { id: string; label: string }[];
  classes: { id: string; name: string; department: string }[];
  products: Product[];
  marketing: { title: string; body: string; tag: string }[];
  bundles: { id: string; kind: string; title: string; blurb: string; hearts: number; comments: number; components: string[] }[];
  templates: { id: string; name: string; inputs: { key: string; label: string; value: number }[] }[];
  towns: { n: string; z: string; d: string; p: string }[];
  languages: Record<string, { h: string; s: string; how: string }>;
}

export const fixture = fixtureJson as unknown as Fixture;
export const departments = fixture.departments;
export const classes = fixture.classes;
export const marketing = fixture.marketing;
export const bundles = fixture.bundles;
export const templates = fixture.templates;
export const towns = fixture.towns;
export const languages = fixture.languages;

export interface CardPrice {
  totalCents: number;
  monthlyCents: number;
  labourCents: number;
}

/** Server-side only. The browser never computes money. */
export function cardPrice(product: Product): CardPrice {
  const materialCents = applyUplift(product.priceCents, 8);
  const fees = computeFees([{ materialCents, labourInLoan: true }], DEFAULT_CONFIG);
  return {
    totalCents: fees.totalCents,
    monthlyCents: indicativeInstalmentCents(fees.totalCents, INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS),
    labourCents: fees.labourCents,
  };
}

interface ApiProduct {
  id: string;
  name: string;
  className?: string;
  department: string;
  brand?: string;
  spec?: string | null;
  unit: string;
  step: number;
  basePriceCents: number;
  heavy: boolean;
  pargoEligible: boolean;
  specs?: SpecRow[];
  related?: ApiProduct[];
  imageKey?: string | null;
  classImageKey?: string | null;
  reviews?: ProductReview[];
  ratingAverage?: number | null;
  ratingCount?: number;
}

export const toProduct = (row: ApiProduct): Product => ({
  id: row.id,
  name: row.name,
  className: row.className ?? "",
  department: row.department,
  brand: row.brand ?? "BuildMax",
  spec: row.spec ?? null,
  unit: row.unit,
  step: row.step,
  priceCents: row.basePriceCents,
  heavy: row.heavy,
  pargoEligible: row.pargoEligible,
  specs: row.specs ?? [],
  related: (row.related ?? []).map((item) => item.id),
  imageUrl: assetUrl(row.imageKey ?? row.classImageKey),
  reviews: row.reviews ?? [],
  ratingAverage: row.ratingAverage ?? null,
  ratingCount: row.ratingCount ?? 0,
});

export interface CatalogueQuery {
  dept?: string;
  className?: string;
  brand?: string;
  q?: string;
  minCents?: number;
  maxCents?: number;
  sort?: "price_asc" | "price_desc" | "name";
  limit?: number;
}

const filterFixture = (opts: CatalogueQuery): Product[] => {
  const q = opts.q?.toLowerCase();
  const items = fixture.products
    .filter((product) => (opts.dept ? product.department === opts.dept : true))
    .filter((product) => (opts.className ? product.className === opts.className : true))
    .filter((product) => (opts.brand ? (product.brand ?? "BuildMax") === opts.brand : true))
    .filter((product) => (opts.minCents === undefined ? true : product.priceCents >= opts.minCents))
    .filter((product) => (opts.maxCents === undefined ? true : product.priceCents <= opts.maxCents))
    .filter((product) =>
      q ? `${product.name} ${product.className} ${product.brand ?? ""} ${product.spec ?? ""}`.toLowerCase().includes(q) : true,
    );
  if (opts.sort === "price_asc") items.sort((a, b) => a.priceCents - b.priceCents);
  if (opts.sort === "price_desc") items.sort((a, b) => b.priceCents - a.priceCents);
  if (opts.sort === "name") items.sort((a, b) => a.name.localeCompare(b.name));
  return items.slice(0, opts.limit ?? 60);
};

export interface CatalogueResult {
  items: Product[];
  offline: boolean;
}

export async function listProducts(opts: CatalogueQuery = {}): Promise<CatalogueResult> {
  const params = new URLSearchParams();
  if (opts.dept) params.set("dept", opts.dept);
  if (opts.className) params.set("class", opts.className);
  if (opts.brand) params.set("brand", opts.brand);
  if (opts.q) params.set("q", opts.q);
  if (opts.minCents !== undefined) params.set("min", String(opts.minCents));
  if (opts.maxCents !== undefined) params.set("max", String(opts.maxCents));
  if (opts.sort) params.set("sort", opts.sort);
  params.set("limit", String(opts.limit ?? 60));
  try {
    const data = await api<{ items: ApiProduct[] }>(`/v1/catalogue/products?${params.toString()}`);
    return { items: data.items.map(toProduct), offline: false };
  } catch {
    return { items: filterFixture(opts), offline: true };
  }
}

export async function getProduct(id: string): Promise<{ product: Product; related: Product[]; offline: boolean } | null> {
  try {
    const data = await api<ApiProduct>(`/v1/catalogue/products/${encodeURIComponent(id)}`);
    return { product: toProduct(data), related: (data.related ?? []).map(toProduct), offline: false };
  } catch {
    const product = fixture.products.find((item) => item.id === id);
    if (!product) return null;
    const related = product.related
      .map((relatedId) => fixture.products.find((item) => item.id === relatedId))
      .filter((item): item is Product => Boolean(item));
    return { product, related, offline: true };
  }
}

export interface SponsoredCard {
  id: string;
  title: string;
  body: string;
  targetUrl: string;
  placement: string;
  productId: string | null;
  productName: string | null;
  imageUrl: string | null;
}

export async function getSponsored(placement: "home" | "search" | "product" = "home"): Promise<SponsoredCard[]> {
  try {
    const data = await api<{
      items: {
        id: string;
        title: string;
        body: string;
        target_url: string;
        placement: string;
        product_id: string | null;
        product_name: string | null;
        product_image_key: string | null;
      }[];
    }>(`/v1/catalogue/sponsored?placement=${placement}`);
    return data.items.map((item) => ({
      id: item.id,
      title: item.title,
      body: item.body,
      targetUrl: item.target_url,
      placement: item.placement,
      productId: item.product_id,
      productName: item.product_name,
      imageUrl: assetUrl(item.product_image_key),
    }));
  } catch {
    return [];
  }
}

export async function getBrands(): Promise<{ brand: string; count: number }[]> {
  try {
    const data = await api<{ items: { brand: string; count: number }[] }>("/v1/catalogue/brands");
    return data.items;
  } catch {
    const counts = new Map<string, number>();
    for (const product of fixture.products) {
      const brand = product.brand ?? "BuildMax";
      counts.set(brand, (counts.get(brand) ?? 0) + 1);
    }
    return [...counts].map(([brand, count]) => ({ brand, count })).sort((a, b) => a.brand.localeCompare(b.brand));
  }
}

export interface MerchRail {
  id: string;
  kind: "best_sellers" | "new_arrivals" | "budget" | "recently_viewed";
  title: string;
  items: Product[];
}

export async function getRails(recent: string[] = []): Promise<MerchRail[]> {
  const params = new URLSearchParams();
  if (recent.length > 0) params.set("recent", recent.slice(0, 8).join(","));
  try {
    const data = await api<{ items: (Omit<MerchRail, "items"> & { items: ApiProduct[] })[] }>(`/v1/catalogue/rails?${params.toString()}`);
    return data.items.map((rail) => ({ ...rail, items: rail.items.map(toProduct) }));
  } catch {
    return [];
  }
}

export interface Headline {
  classId: string;
  className: string;
  department: string;
  rank: number;
  source: string;
  note: string | null;
  product: Product;
}

export async function getHeadlines(limit = 12): Promise<Headline[]> {
  try {
    const data = await api<{ items: (Omit<Headline, "product"> & { product: ApiProduct })[] }>("/v1/catalogue/headlines");
    return data.items
      .filter((item) => item.rank === 1)
      .slice(0, limit)
      .map((item) => ({ ...item, product: toProduct(item.product) }));
  } catch {
    return [];
  }
}

export interface TemplateLine {
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
  tier: "essential" | "recommended" | "optional";
  zone: string;
  reason: string;
}

export interface TemplatePlan {
  id: string;
  name: string;
  description: string;
  status: string;
  validatedRole: string | null;
  validatedAt: string | null;
  inputs: { key: string; label: string; unit: string; min: number; max: number; step: number; value: number }[];
  lines: TemplateLine[];
  completeness: {
    percent: number;
    essential: { selected: number; total: number };
    recommended: { selected: number; total: number };
    optional: { selected: number; total: number };
  };
}

interface ApiTemplate extends Omit<TemplatePlan, "lines"> {
  lines: (Omit<TemplateLine, "productName" | "unit"> & { productName?: string; unit?: string })[];
}

const fixturePlan = (id: string): TemplatePlan | null => {
  const plan = planTemplate(id);
  if (!plan) return null;
  return {
    id: plan.template.id,
    name: plan.template.name,
    description: plan.template.description,
    status: "validated",
    validatedRole: "qs",
    validatedAt: null,
    inputs: plan.template.inputs,
    lines: plan.lines.map((line) => {
      const product = fixture.products.find((item) => item.id === line.productId);
      return { ...line, productName: product?.name ?? line.productId, unit: product?.unit ?? "unit" };
    }),
    completeness: plan.completeness,
  };
};

export async function getTemplates(): Promise<{ items: TemplatePlan[]; offline: boolean }> {
  try {
    const data = await api<{ items: ApiTemplate[] }>("/v1/catalogue/templates");
    return {
      items: data.items.map((item) => ({
        ...item,
        lines: item.lines.map((line) => ({ ...line, productName: line.productName ?? line.productId, unit: line.unit ?? "unit" })),
      })),
      offline: false,
    };
  } catch {
    return {
      items: templateDefinitions.map((template) => fixturePlan(template.id)).filter((item): item is TemplatePlan => item !== null),
      offline: true,
    };
  }
}

export async function getTowns(): Promise<{ town: string; province: string; leadTime: string; fulfilment: string }[]> {
  try {
    const data = await api<{ items: { town: string; province: string; lead_time: string; fulfilment: string }[] }>("/v1/catalogue/towns");
    return data.items.map((row) => ({ town: row.town, province: row.province, leadTime: row.lead_time, fulfilment: row.fulfilment }));
  } catch {
    return fixture.towns.map((row) => ({ town: row.n, province: row.z, leadTime: row.d, fulfilment: row.p }));
  }
}

export interface SupplierSummary {
  id: string;
  slug: string;
  name: string;
  tagline?: string;
  description?: string;
  logoKey?: string;
  productCount: number;
}

export interface SupplierContent {
  id: string;
  supplierId: string;
  headline: string;
  body: string;
  status: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface SupplierPage extends SupplierSummary {
  websiteUrl?: string;
  products: Product[];
  content?: SupplierContent;
}

interface ApiSupplierPage extends Omit<SupplierPage, "products"> {
  products: ApiProduct[];
}

export async function listSuppliers(): Promise<SupplierSummary[]> {
  try {
    return (await api<{ items: SupplierSummary[] }>("/v1/suppliers")).items;
  } catch {
    return [];
  }
}

export async function getSupplier(slug: string): Promise<SupplierPage | null> {
  try {
    const page = await api<ApiSupplierPage>(`/v1/suppliers/${encodeURIComponent(slug)}`);
    return { ...page, products: page.products.map(toProduct) };
  } catch {
    return null;
  }
}
