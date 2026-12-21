import { api } from "./api.ts";

export interface CaseStudy {
  id: string;
  slug: string;
  title: string;
  summary: string;
  challenge: string | null;
  solution: string | null;
  outcome: string | null;
  location: string | null;
  completedOn: string | null;
  budgetCents: number | null;
  ownerName: string;
  consentStatus: string;
  publishedAt: string;
}

export async function listCaseStudies(): Promise<CaseStudy[]> {
  try {
    const data = await api<{ items: CaseStudy[] }>("/v1/case-studies");
    return data.items;
  } catch {
    return [];
  }
}

export async function getCaseStudy(slug: string): Promise<CaseStudy | null> {
  try {
    return await api<CaseStudy>(`/v1/case-studies/${encodeURIComponent(slug)}`);
  } catch {
    return null;
  }
}

export const caseStudyBudget = (cents: number | null): string | null =>
  cents === null ? null : `R${(cents / 100).toLocaleString("en-ZA", { maximumFractionDigits: 0 })}`;
