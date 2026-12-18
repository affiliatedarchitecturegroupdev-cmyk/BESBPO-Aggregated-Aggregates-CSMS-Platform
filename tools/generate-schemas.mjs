// Generate Zod schemas and types from docs/specs/openapi.yaml.
// Usage: node tools/generate-schemas.mjs [--check]
// --check fails when the committed output differs from a fresh generation.
import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "yaml";

const SOURCE = "docs/specs/openapi.yaml";
const TARGET = "packages/shared/src/generated/openapi.ts";

const spec = parse(readFileSync(SOURCE, "utf8"));
const schemas = spec.components?.schemas ?? {};
const check = process.argv.includes("--check");

const lowerFirst = (value) => value.charAt(0).toLowerCase() + value.slice(1);
const schemaName = (component) => `${lowerFirst(component)}Schema`;
const valuesName = (component) => `${component.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase()}_VALUES`;
const literal = (value) => JSON.stringify(value);

function refTarget(ref) {
  const prefix = "#/components/schemas/";
  if (!ref.startsWith(prefix)) throw new Error(`unsupported $ref ${ref}`);
  return ref.slice(prefix.length);
}

function dependencies(node, found = new Set()) {
  if (!node || typeof node !== "object") return found;
  if (typeof node.$ref === "string") found.add(refTarget(node.$ref));
  for (const value of Object.values(node)) dependencies(value, found);
  return found;
}

function orderedComponents() {
  const visited = new Set();
  const ordered = [];
  const visit = (name) => {
    if (visited.has(name)) return;
    visited.add(name);
    for (const dependency of dependencies(schemas[name])) visit(dependency);
    ordered.push(name);
  };
  for (const name of Object.keys(schemas)) visit(name);
  return ordered;
}

function scalar(schema) {
  let base;
  switch (schema.type) {
    case "string":
      base = schema.enum ? `z.enum([${schema.enum.map(literal).join(", ")}])` : "z.string()";
      if (schema.format === "email") base += ".email()";
      if (typeof schema.minLength === "number") base += `.min(${schema.minLength})`;
      if (typeof schema.maxLength === "number") base += `.max(${schema.maxLength})`;
      break;
    case "integer":
      base = "z.number().int()";
      break;
    case "number":
      base = "z.number()";
      break;
    case "boolean":
      base = "z.boolean()";
      break;
    default:
      base = "z.unknown()";
  }
  if (schema.type === "integer" || schema.type === "number") {
    if (typeof schema.minimum === "number") base += `.min(${schema.minimum})`;
    if (typeof schema.maximum === "number") base += `.max(${schema.maximum})`;
    if (typeof schema.exclusiveMinimum === "number") base += `.gt(${schema.exclusiveMinimum})`;
  }
  return base;
}

function expression(schema, indent = 0) {
  if (!schema || Object.keys(schema).length === 0) return "z.unknown()";

  if (schema.$ref) return schemaName(refTarget(schema.$ref));

  if (Array.isArray(schema.type)) {
    const types = schema.type.filter((type) => type !== "null");
    if (schema.type.includes("null") && types.length === 1) {
      return `${expression({ ...schema, type: types[0] }, indent)}.nullable()`;
    }
    throw new Error(`unsupported union type ${JSON.stringify(schema.type)}`);
  }

  if (schema.allOf) {
    if (schema.allOf.length !== 1) throw new Error("only single-entry allOf is supported");
    const inner = expression(schema.allOf[0], indent);
    return "default" in schema ? `${inner}.default(${literal(schema.default)})` : inner;
  }

  if (schema.enum) {
    const inner = `z.enum([${schema.enum.map(literal).join(", ")}])`;
    return "default" in schema ? `${inner}.default(${literal(schema.default)})` : inner;
  }

  if (schema.type === "object" || schema.properties) {
    const required = new Set(schema.required ?? []);
    const entries = Object.entries(schema.properties ?? {});
    if (entries.length === 0) return "z.object({})";
    const pad = " ".repeat(indent + 2);
    const lines = entries.map(([name, property]) => {
      let value = expression(property, indent + 2);
      if (!("default" in property) && !required.has(name)) value += ".optional()";
      return `${pad}${name}: ${value},`;
    });
    return `z.object({\n${lines.join("\n")}\n${" ".repeat(indent)}})`;
  }

  if (schema.type === "array") {
    let inner = `z.array(${expression(schema.items ?? {}, indent)})`;
    if (typeof schema.minItems === "number") inner += `.min(${schema.minItems})`;
    if (typeof schema.maxItems === "number") inner += `.max(${schema.maxItems})`;
    return inner;
  }

  return scalar(schema);
}

const blocks = [
  "// Generated from docs/specs/openapi.yaml by tools/generate-schemas.mjs. Do not edit by hand.",
  'import { z } from "zod";',
];

for (const name of orderedComponents()) {
  const schema = schemas[name];
  if (schema.enum) {
    blocks.push(`export const ${valuesName(name)} = [${schema.enum.map(literal).join(", ")}] as const;`);
    blocks.push(`export type ${name} = (typeof ${valuesName(name)})[number];`);
    blocks.push(`export const ${schemaName(name)} = z.enum(${valuesName(name)});`);
  } else {
    blocks.push(`export const ${schemaName(name)} = ${expression(schema)};`);
    blocks.push(`export type ${name} = z.infer<typeof ${schemaName(name)}>;`);
  }
  blocks.push("");
}

const output = `${blocks.join("\n").trimEnd()}\n`;

if (check) {
  const current = (() => {
    try {
      return readFileSync(TARGET, "utf8");
    } catch {
      return "";
    }
  })();
  if (current !== output) {
    console.error(`${TARGET} is out of date. Run: pnpm schemas:generate`);
    process.exit(1);
  }
  console.log(`${TARGET} matches ${SOURCE}`);
} else {
  writeFileSync(TARGET, output);
  console.log(`wrote ${TARGET} (${Object.keys(schemas).length} schemas)`);
}
