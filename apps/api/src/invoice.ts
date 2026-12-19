import { formatRand } from "@csms/fee-engine";

export interface InvoiceLine {
  description: string;
  quantity: number;
  unitPriceCents: number;
  lineCents: number;
}

export interface InvoiceData {
  invoiceNumber: string;
  orderRef: string;
  issuedAt: string;
  dueAt: string;
  customerName: string;
  customerEmail: string;
  subtotalCents: number;
  vatCents: number;
  totalCents: number;
  lines: InvoiceLine[];
}

const pdfEscape = (value: string): string => value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

const text = (value: string, x: number, y: number, size = 10): string => `BT /F1 ${size} Tf ${x} ${y} Td (${pdfEscape(value)}) Tj ET`;

/** A small, deterministic PDF so the cash invoice works without a rendering dependency. */
export function buildCashInvoicePdf(invoice: InvoiceData): Uint8Array {
  const lines: string[] = [
    text("AGGREGATED AGGREGATES (BESBPO GROUP PTY LTD)", 50, 790, 14),
    text("Tax invoice - cash and EFT fallback", 50, 770, 11),
    text(`Invoice ${invoice.invoiceNumber}`, 50, 748),
    text(`Order ${invoice.orderRef}`, 50, 732),
    text(`Issued ${invoice.issuedAt.slice(0, 10)}   Due ${invoice.dueAt.slice(0, 10)}`, 50, 716),
    text(`Customer ${invoice.customerName}`, 50, 700),
    text(`Email ${invoice.customerEmail}`, 50, 684),
    text("Description", 50, 656, 9),
    text("Qty", 360, 656, 9),
    text("Unit", 400, 656, 9),
    text("Amount", 480, 656, 9),
    text("--------------------------------------------------------------------------------", 50, 648, 8),
  ];
  let y = 632;
  for (const line of invoice.lines.slice(0, 24)) {
    const description = line.description.length > 54 ? `${line.description.slice(0, 51)}...` : line.description;
    lines.push(text(description, 50, y, 9));
    lines.push(text(String(line.quantity), 360, y, 9));
    lines.push(text(formatRand(line.unitPriceCents), 400, y, 9));
    lines.push(text(formatRand(line.lineCents), 480, y, 9));
    y -= 14;
  }
  lines.push(text("--------------------------------------------------------------------------------", 50, y - 4, 8));
  lines.push(text(`Subtotal (VAT included) ${formatRand(invoice.subtotalCents)}`, 320, y - 22));
  lines.push(text(`VAT at 15% ${formatRand(invoice.vatCents)}`, 320, y - 38));
  lines.push(text(`Total ${formatRand(invoice.totalCents)}`, 320, y - 58, 12));
  lines.push(text("Pay by EFT to Aggregated Aggregates. Use the invoice number as reference.", 50, y - 86, 9));
  lines.push(text("This invoice is not a credit agreement. Nedbank holds any credit decision.", 50, y - 100, 9));
  lines.push(text("DRAFT: legal review. Banking details are issued with the payment instruction.", 50, y - 114, 8));

  const content = lines.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${new TextEncoder().encode(content).length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(new TextEncoder().encode(pdf).length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
