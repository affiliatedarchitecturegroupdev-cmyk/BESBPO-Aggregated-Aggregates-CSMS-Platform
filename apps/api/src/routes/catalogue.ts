import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { mapProduct, type ProductRow } from "../db.ts";
import type { AppBindings } from "../env.ts";

interface ProductWithSpecs extends ProductRow {
  specs?: { label: string; value: string }[];
}

export const catalogue = new Hono<AppBindings>()
  .get("/products", async (c) => {
    const dept = c.req.query("dept");
    const cls = c.req.query("class");
    const q = c.req.query("q");
    const limit = Math.min(Math.max(Number(c.req.query("limit") ?? 60) || 60, 1), 200);
    const offset = Math.max(Number(c.req.query("offset") ?? 0) || 0, 0);

    const where = ["p.active=1"];
    const args: (string | number)[] = [];
    if (dept) {
      where.push("p.department=?");
      args.push(dept);
    }
    if (cls) {
      where.push("c.name=?");
      args.push(cls);
    }
    if (q) {
      where.push("(p.name LIKE ? OR p.spec LIKE ? OR c.name LIKE ?)");
      const like = `%${q}%`;
      args.push(like, like, like);
    }
    const sql = `SELECT p.*, c.name AS class_name FROM products p JOIN product_classes c ON c.id=p.class_id
      WHERE ${where.join(" AND ")} ORDER BY p.department, p.name LIMIT ? OFFSET ?`;
    const rows = await c.env.DB.prepare(sql)
      .bind(...args, limit, offset)
      .all<ProductRow>();
    return c.json({ items: rows.results.map(mapProduct), limit, offset });
  })
  .get("/classes", async (c) => {
    const rows = await c.env.DB.prepare("SELECT id, name, department FROM product_classes ORDER BY department, name").all<{
      id: string;
      name: string;
      department: string;
    }>();
    return c.json({ items: rows.results });
  })
  .get("/products/:id", async (c) => {
    const id = c.req.param("id");
    const row = await c.env.DB.prepare(
      "SELECT p.*, c.name AS class_name FROM products p JOIN product_classes c ON c.id=p.class_id WHERE p.id=? AND p.active=1",
    )
      .bind(id)
      .first<ProductWithSpecs>();
    if (!row) return c.json(errorEnvelope("not_found", "product not found", c.get("requestId")), 404);

    const [specs, related] = await Promise.all([
      c.env.DB.prepare("SELECT label, value FROM product_specs WHERE product_id=? ORDER BY sort")
        .bind(id)
        .all<{ label: string; value: string }>(),
      c.env.DB.prepare(
        `SELECT p.*, c.name AS class_name FROM product_relations r
         JOIN products p ON p.id=r.related_id JOIN product_classes c ON c.id=p.class_id
         WHERE r.product_id=? AND p.active=1 LIMIT 8`,
      )
        .bind(id)
        .all<ProductRow>(),
    ]);
    return c.json({ ...mapProduct(row), specs: specs.results, related: related.results.map(mapProduct) });
  });
