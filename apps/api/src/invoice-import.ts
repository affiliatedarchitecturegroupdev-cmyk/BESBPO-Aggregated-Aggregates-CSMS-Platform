import { PRICE_LOCK_DAYS } from "@csms/domain";
import type {
  InvoiceImport,
  InvoiceImportCheck,
  InvoiceImportConfirmRequest,
  InvoiceImportLine,
  InvoiceImportLineInput,
  InvoiceImportRequest,
  LabourMode,
} from "@csms/shared";
import { audit, newId, nowIso, orderRef, upsertUser } from "./db.ts";
import { type Priced, priceLines } from "./pricing.ts";

interface ProductRow {
  id: string;
  name: string;
  unit: string;
  base_price_cents: number;
}

interface InvoiceImportRow {
  id: string;
  filename: string;
  invoice_number: string | null;
  invoice_date: string | null;
  supplier_name: string | null;
  customer_email: string | null;
  customer_name: string | null;
  invoice_total_cents: number;
  csms_materials_cents: number;
  csms_total_cents: number;
  labour_mode: LabourMode;
  status: "read" | "confirmed" | "rejected";
  lines_json: string;
  checks_json: string;
  order_id: string | null;
  order_ref: string | null;
  imported_by: string;
  created_at: string;
  confirmed_at: string | null;
  confirmed_by: string | null;
}

interface BuiltInvoice {
  invoiceNumber: string;
  invoiceDate: string;
  supplierName: string | null;
  customerEmail: string | null;
  customerName: string | null;
  invoiceTotalCents: number;
  csmsMaterialsCents: number;
  csmsTotalCents: number;
  lines: InvoiceImportLine[];
  checks: InvoiceImportCheck[];
  priced: Priced | null;
}

export class InvoiceImportError extends Error {
  status: 400 | 404 | 409;
  code: "invalid_request" | "not_found" | "conflict";

  constructor(status: 400 | 404 | 409, code: "invalid_request" | "not_found" | "conflict", message: string) {
    super(message);
    this.name = "InvoiceImportError";
    this.status = status;
    this.code = code;
  }
}

const normalize = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const money = (cents: number): string => `R${(cents / 100).toFixed(2)}`;
const today = (): string => new Date().toISOString().slice(0, 10);

const parseMoney = (value: string): number => {
  const cleaned = value.replace(/[Rr\s]/g, "");
  if (!cleaned) throw new InvoiceImportError(400, "invalid_request", "A line amount is missing.");
  const normalised = cleaned.includes(",") && cleaned.includes(".") ? cleaned.replace(/,/g, "") : cleaned.replace(",", ".");
  const amount = Number(normalised);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new InvoiceImportError(400, "invalid_request", `Cannot read the amount "${value}".`);
  }
  return Math.round(amount * 100);
};

const parseQuantity = (value: string): number => {
  const quantity = Number(value.replace(/[\s,]/g, ""));
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new InvoiceImportError(400, "invalid_request", `Cannot read the quantity "${value}".`);
  }
  return quantity;
};

export function parseInvoiceText(text: string): InvoiceImportLineInput[] {
  const lines: InvoiceImportLineInput[] = [];
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split("|").map((part) => part.trim());
    if (parts.length < 3 || !parts[0]) {
      throw new InvoiceImportError(
        400,
        "invalid_request",
        `Line ${index + 1}: use "description | quantity | amount" or "description | quantity | unit price | amount".`,
      );
    }
    const description = parts[0].slice(0, 200);
    const quantity = parseQuantity(parts[1] ?? "");
    if (parts.length === 3) {
      const lineCents = parseMoney(parts[2] ?? "");
      lines.push({ description, quantity, lineCents, unitPriceCents: Math.round(lineCents / quantity) });
    } else {
      const unitPriceCents = parseMoney(parts[2] ?? "");
      const lineCents = parts[3] ? parseMoney(parts[3]) : unitPriceCents * quantity;
      lines.push({ description, quantity, unitPriceCents, lineCents });
    }
  }
  if (lines.length === 0) {
    throw new InvoiceImportError(400, "invalid_request", "No invoice lines were supplied.");
  }
  return lines;
}

const sampleInvoice = (): InvoiceImportLineInput[] => [
  { description: "Clay stock brick", quantity: 10_000, unitPriceCents: 386, lineCents: 3_860_000 },
  { description: "Delivery, Durban", quantity: 1, unitPriceCents: 0, lineCents: 0 },
];

const resolveLines = (input: InvoiceImportRequest): InvoiceImportLineInput[] => {
  if (input.lines && input.lines.length > 0) return input.lines;
  if (input.text?.trim()) return parseInvoiceText(input.text);
  if (/inv[-_ ]?48812|sample invoice/i.test(input.filename)) return sampleInvoice();
  throw new InvoiceImportError(
    400,
    "invalid_request",
    "Automatic PDF reading is not enabled here. Paste the invoice lines, or open the sample invoice.",
  );
};

const loadProducts = async (db: D1Database): Promise<ProductRow[]> => {
  const rows = await db.prepare("SELECT id, name, unit, base_price_cents FROM products WHERE active=1").all<ProductRow>();
  return rows.results.sort((a, b) => b.name.length - a.name.length);
};

const matchProduct = (description: string, explicitId: string | undefined, products: ProductRow[]): ProductRow | null => {
  if (explicitId) {
    const explicit = products.find((product) => product.id === explicitId);
    if (explicit) return explicit;
  }
  const target = normalize(description);
  const exact = products.find((product) => normalize(product.name) === target);
  if (exact) return exact;
  const contained = products.find((product) => {
    const name = normalize(product.name);
    return target.includes(name) || name.includes(target);
  });
  if (contained) return contained;
  const words = new Set(target.split(" ").filter(Boolean));
  return (
    products.find((product) => {
      const tokens = normalize(product.name)
        .split(" ")
        .filter((token) => token.length > 2);
      return tokens.length > 0 && tokens.every((token) => words.has(token));
    }) ?? null
  );
};

const matchLines = async (db: D1Database, inputs: InvoiceImportLineInput[]): Promise<InvoiceImportLine[]> => {
  const products = await loadProducts(db);
  return inputs.map((line, index) => {
    const product = matchProduct(line.description, line.productId, products);
    const unitPriceCents = line.unitPriceCents ?? Math.round(line.lineCents / line.quantity);
    return {
      lineNo: index + 1,
      description: line.description,
      quantity: line.quantity,
      unitPriceCents,
      lineCents: line.lineCents,
      productId: product?.id ?? null,
      productName: product?.name ?? null,
      basePriceCents: product?.base_price_cents ?? null,
      matchStatus: product ? "matched" : line.lineCents === 0 ? "included" : "unmatched",
      included: true,
    };
  });
};

const priceMatchedLines = async (db: D1Database, lines: InvoiceImportLine[], labourMode: LabourMode): Promise<Priced | null> => {
  const matched = lines.filter((line) => line.included && line.productId);
  if (matched.length === 0) return null;
  return priceLines(
    db,
    matched.map((line) => ({
      productId: line.productId as string,
      quantity: line.quantity,
      labourInLoan: labourMode === "inside_loan",
    })),
  );
};

const buildInvoice = async (
  db: D1Database,
  input: InvoiceImportRequest,
  labourMode: LabourMode,
  excludeId?: string,
): Promise<BuiltInvoice> => {
  const rawLines = resolveLines(input);
  const lines = await matchLines(db, rawLines);
  const invoiceTotalCents = input.totalCents ?? rawLines.reduce((sum, line) => sum + line.lineCents, 0);
  const invoiceNumber = (input.invoiceNumber ?? input.filename.replace(/\.pdf$/i, "")).trim().toUpperCase().slice(0, 80);
  if (!invoiceNumber) throw new InvoiceImportError(400, "invalid_request", "An invoice number is required.");
  const invoiceDate = input.invoiceDate ?? today();
  const invoiceTime = Date.parse(`${invoiceDate}T00:00:00Z`);
  const priceLockPassed = Number.isFinite(invoiceTime) && invoiceTime + PRICE_LOCK_DAYS * 86_400_000 >= Date.now();
  const duplicate = await db
    .prepare("SELECT id FROM invoice_imports WHERE status='confirmed' AND invoice_number=? AND id<>?")
    .bind(invoiceNumber, excludeId ?? "")
    .first<{ id: string }>();
  const includedTotal = lines.filter((line) => line.included).reduce((sum, line) => sum + line.lineCents, 0);
  const charged = lines.filter((line) => line.included && line.lineCents > 0);
  const matched = lines.filter((line) => line.included && line.productId);
  const priced = await priceMatchedLines(db, lines, labourMode);
  const csmsMaterialsCents = priced?.breakdown.materialsCents ?? 0;
  const csmsTotalCents = priced?.breakdown.totalCents ?? 0;

  const checks: InvoiceImportCheck[] = [
    {
      key: "total_matches_lines",
      label: "Invoice total matches the lines",
      passed: includedTotal === invoiceTotalCents,
      detail: `${money(includedTotal)} of ${money(invoiceTotalCents)}`,
    },
    {
      key: "lines_matched",
      label: "Every charged line matches the catalogue",
      passed: charged.length > 0 && charged.every((line) => Boolean(line.productId)),
      detail: charged.some((line) => !line.productId)
        ? `No catalogue match for ${charged
            .filter((line) => !line.productId)
            .map((line) => line.description)
            .join(", ")}`
        : `${charged.length} charged line${charged.length === 1 ? "" : "s"}`,
    },
    {
      key: "price_matches_catalogue",
      label: "Invoice prices match current catalogue prices",
      passed: matched.length > 0 && matched.every((line) => line.unitPriceCents === line.basePriceCents),
      detail: matched.some((line) => line.unitPriceCents !== line.basePriceCents)
        ? "The invoice price differs from today's catalogue. A person may accept the difference."
        : "Catalogue prices agree",
    },
    {
      key: "not_already_financed",
      label: "Invoice is not already financed",
      passed: !duplicate,
      detail: duplicate ? `Invoice ${invoiceNumber} is already confirmed` : "No earlier confirmed import",
    },
    {
      key: "price_lock",
      label: `Invoice is within the ${PRICE_LOCK_DAYS}-day price lock`,
      passed: priceLockPassed,
      detail: priceLockPassed ? `Invoice date ${invoiceDate}` : `Invoice date ${invoiceDate} is older than ${PRICE_LOCK_DAYS} days`,
    },
    {
      key: "within_credit_range",
      label: "CSMS total is within the R30 000 to R400 000 credit range",
      passed: priced?.breakdown.limit === "ok",
      detail: priced ? `${money(csmsTotalCents)} at this labour setting` : "No catalogue-matched lines to price",
    },
  ];

  return {
    invoiceNumber,
    invoiceDate,
    supplierName: input.supplierName ?? null,
    customerEmail: input.customerEmail ?? null,
    customerName: input.customerName ?? null,
    invoiceTotalCents,
    csmsMaterialsCents,
    csmsTotalCents,
    lines,
    checks,
    priced,
  };
};

const toDto = (row: InvoiceImportRow): InvoiceImport => ({
  id: row.id,
  filename: row.filename,
  invoiceNumber: row.invoice_number,
  invoiceDate: row.invoice_date,
  supplierName: row.supplier_name,
  customerEmail: row.customer_email,
  customerName: row.customer_name,
  status: row.status,
  invoiceTotalCents: row.invoice_total_cents,
  csmsMaterialsCents: row.csms_materials_cents,
  csmsTotalCents: row.csms_total_cents,
  labourMode: row.labour_mode,
  checks: JSON.parse(row.checks_json) as InvoiceImportCheck[],
  lines: JSON.parse(row.lines_json) as InvoiceImportLine[],
  orderId: row.order_id,
  orderRef: row.order_ref,
  createdAt: row.created_at,
  confirmedAt: row.confirmed_at,
});

const selectImport = (db: D1Database, id: string): Promise<InvoiceImportRow | null> =>
  db
    .prepare(`SELECT ii.*, o.order_ref FROM invoice_imports ii LEFT JOIN orders o ON o.id=ii.order_id WHERE ii.id=?`)
    .bind(id)
    .first<InvoiceImportRow>();

export async function readInvoice(db: D1Database, input: InvoiceImportRequest, actorId: string, actorRole: string): Promise<InvoiceImport> {
  const built = await buildInvoice(db, input, "paid_separately");
  const id = newId("invimp");
  const createdAt = nowIso();
  await db
    .prepare(
      `INSERT INTO invoice_imports (id, filename, invoice_number, invoice_date, supplier_name, customer_email, customer_name,
       invoice_total_cents, csms_materials_cents, csms_total_cents, labour_mode, status, lines_json, checks_json,
       imported_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(
      id,
      input.filename,
      built.invoiceNumber,
      built.invoiceDate,
      built.supplierName,
      built.customerEmail,
      built.customerName,
      built.invoiceTotalCents,
      built.csmsMaterialsCents,
      built.csmsTotalCents,
      "paid_separately",
      "read",
      JSON.stringify(built.lines),
      JSON.stringify(built.checks),
      actorId,
      createdAt,
    )
    .run();
  await audit(db, {
    actorId,
    actorRole,
    action: "invoice_import.read",
    entity: "invoice_import",
    entityId: id,
    detail: { invoiceNumber: built.invoiceNumber, invoiceTotalCents: built.invoiceTotalCents, lines: built.lines.length },
  });
  const row = await selectImport(db, id);
  if (!row) throw new InvoiceImportError(404, "not_found", "invoice import not found");
  return toDto(row);
}

export async function listInvoiceImports(db: D1Database): Promise<InvoiceImport[]> {
  const rows = await db
    .prepare(
      `SELECT ii.*, o.order_ref FROM invoice_imports ii LEFT JOIN orders o ON o.id=ii.order_id
       ORDER BY ii.created_at DESC LIMIT 50`,
    )
    .all<InvoiceImportRow>();
  return rows.results.map(toDto);
}

export async function getInvoiceImport(db: D1Database, id: string): Promise<InvoiceImport | null> {
  const row = await selectImport(db, id);
  return row ? toDto(row) : null;
}

export async function confirmInvoiceImport(
  db: D1Database,
  id: string,
  input: InvoiceImportConfirmRequest,
  actorId: string,
  actorRole: string,
): Promise<{ import: InvoiceImport; orderId: string; orderRef: string; state: "quoted"; totalCents: number }> {
  const row = await selectImport(db, id);
  if (!row) throw new InvoiceImportError(404, "not_found", "invoice import not found");
  if (row.status !== "read") throw new InvoiceImportError(409, "conflict", "This invoice has already been confirmed.");

  if (input.lines && input.lines.length === 0) {
    throw new InvoiceImportError(400, "invalid_request", "Select at least one invoice line to confirm.");
  }
  const storedLines = JSON.parse(row.lines_json) as InvoiceImportLine[];
  const lines: InvoiceImportLineInput[] =
    input.lines && input.lines.length > 0
      ? input.lines
      : storedLines.map((line) => ({
          description: line.description,
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          lineCents: line.lineCents,
          ...(line.productId ? { productId: line.productId } : {}),
        }));
  const customerEmail = (input.customerEmail ?? row.customer_email ?? "").trim().toLowerCase();
  if (!customerEmail) throw new InvoiceImportError(400, "invalid_request", "A customer email is required before creating the application.");
  const customerName = input.customerName ?? row.customer_name ?? null;

  const built = await buildInvoice(
    db,
    {
      filename: row.filename,
      invoiceNumber: row.invoice_number ?? undefined,
      invoiceDate: row.invoice_date ?? undefined,
      supplierName: row.supplier_name ?? undefined,
      customerEmail,
      ...(customerName ? { customerName } : {}),
      totalCents: row.invoice_total_cents,
      lines,
    },
    input.labourMode,
    row.id,
  );

  const blocking = built.checks.filter((check) => !check.passed && check.key !== "price_matches_catalogue");
  if (blocking.length > 0) {
    throw new InvoiceImportError(409, "conflict", blocking.map((check) => check.label).join(". "));
  }
  const priceCheck = built.checks.find((check) => check.key === "price_matches_catalogue");
  if (priceCheck && !priceCheck.passed && !input.acceptPriceDifference) {
    throw new InvoiceImportError(409, "conflict", "Invoice prices differ from today's catalogue. Accept the difference to continue.");
  }
  if (!built.priced) throw new InvoiceImportError(409, "conflict", "No catalogue-matched lines to finance.");

  const existingUser = await db.prepare("SELECT id FROM users WHERE email=?").bind(customerEmail).first<{ id: string }>();
  const userId = existingUser?.id ?? newId("cust");
  if (!existingUser) {
    await upsertUser(db, { id: userId, email: customerEmail, ...(customerName ? { name: customerName } : {}) });
  }

  const at = nowIso();
  const quoteId = newId("quo");
  const orderId = newId("ord");
  const ref = orderRef();
  const expiresAt = new Date(Date.now() + PRICE_LOCK_DAYS * 86_400_000).toISOString();
  const breakdown = built.priced.breakdown;
  const statements = [
    db
      .prepare(
        `INSERT INTO quotes (id, user_id, status, labour_mode, materials_cents, labour_cents, surcharge_cents, consultation_fee_cents,
         orchestration_fee_cents, total_cents, fee_config_json, locked_at, expires_at, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        quoteId,
        userId,
        "locked",
        input.labourMode,
        breakdown.materialsCents,
        breakdown.labourCents,
        breakdown.surchargeCents,
        breakdown.consultationFeeCents,
        breakdown.orchestrationFeeCents,
        breakdown.totalCents,
        JSON.stringify({ source: "invoice_import", invoiceNumber: built.invoiceNumber, upliftPercent: 8, surchargeMode: "flat" }),
        at,
        expiresAt,
        at,
      ),
    ...built.priced.lines.map((line) =>
      db
        .prepare(
          `INSERT INTO quote_lines (id, quote_id, product_id, description, quantity, unit_price_cents, line_cents, tier, labour_in_loan)
           VALUES (?,?,?,?,?,?,?,?,?)`,
        )
        .bind(
          newId("ql"),
          quoteId,
          line.productId,
          line.name,
          line.quantity,
          line.unitPriceCents,
          line.lineCents,
          null,
          line.labourInLoan ? 1 : 0,
        ),
    ),
    db
      .prepare(
        `INSERT INTO orders (id, order_ref, quote_id, user_id, state, total_cents, delivery_address_id, referrer_code, delivery_method, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(orderId, ref, quoteId, userId, "quoted", breakdown.totalCents, null, null, "delivery", at, at),
    db
      .prepare(
        `UPDATE invoice_imports SET status='confirmed', order_id=?, confirmed_at=?, confirmed_by=?, customer_email=?, customer_name=?,
         labour_mode=?, csms_materials_cents=?, csms_total_cents=?, lines_json=?, checks_json=? WHERE id=?`,
      )
      .bind(
        orderId,
        at,
        actorId,
        customerEmail,
        customerName,
        input.labourMode,
        built.csmsMaterialsCents,
        built.csmsTotalCents,
        JSON.stringify(built.lines),
        JSON.stringify(built.checks),
        row.id,
      ),
  ];
  await db.batch(statements);

  await audit(db, {
    actorId,
    actorRole,
    action: "order.created",
    entity: "order",
    entityId: orderId,
    detail: { orderRef: ref, quoteId, source: "invoice_import", invoiceNumber: built.invoiceNumber, totalCents: breakdown.totalCents },
  });
  await audit(db, {
    actorId,
    actorRole,
    action: "invoice_import.confirmed",
    entity: "invoice_import",
    entityId: row.id,
    detail: { orderId, orderRef: ref, invoiceNumber: built.invoiceNumber, invoiceTotalCents: built.invoiceTotalCents },
  });

  const updated = await selectImport(db, row.id);
  if (!updated) throw new InvoiceImportError(404, "not_found", "invoice import not found");
  return { import: toDto(updated), orderId, orderRef: ref, state: "quoted", totalCents: breakdown.totalCents };
}
