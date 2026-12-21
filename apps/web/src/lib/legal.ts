import legalJson from "../data/legal.json";
import { api } from "./api.ts";

export interface LegalSection {
  heading: string;
  body: string[];
}

export interface LegalDoc {
  slug?: string;
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
  version?: number;
}

export const legalDocs = Object.fromEntries((legalJson as unknown as LegalDoc[]).map((doc) => [doc.slug, doc])) as Record<string, LegalDoc>;

interface ApiLegalDoc {
  slug: string;
  title: string;
  intro: string;
  sections: LegalSection[];
  version: number;
  publishedAt: string | null;
}

/** The published CMS version wins; the checked-in master pack keeps the page readable offline. */
export async function getLegalDoc(slug: string): Promise<LegalDoc> {
  try {
    const doc = await api<ApiLegalDoc>(`/v1/legal/${encodeURIComponent(slug)}`);
    return {
      slug: doc.slug,
      title: doc.title,
      intro: doc.intro,
      sections: doc.sections,
      updated: (doc.publishedAt ?? "").slice(0, 10),
      version: doc.version,
    };
  } catch {
    return (
      legalDocs[slug] ?? {
        slug,
        title: "Legal document",
        updated: "2026-12-21",
        intro: "This document is not available right now. Please contact the sales desk.",
        sections: [],
      }
    );
  }
}
