import { z } from "zod";

export const CLAUSE_CATEGORIES = [
  "Payment terms",
  "Termination",
  "Confidentiality",
  "Indemnification",
  "Liability limitation",
  "Intellectual property",
  "Governing law",
  "Dispute resolution",
  "Renewal",
  "Obligations",
  "Warranties",
  "Data protection",
  "Other",
] as const;

export const RISK_SEVERITIES = ["high", "medium", "low"] as const;

const categorySchema = z.enum(CLAUSE_CATEGORIES);
const severitySchema = z.enum(RISK_SEVERITIES);

const contractAnalysisSchema = z.object({
  summary: z.object({
    overview: z.string(),
    parties: z.array(z.string()),
    purpose: z.string(),
    effectiveDate: z.string(),
    term: z.string(),
    paymentTerms: z.string(),
    terminationTerms: z.string(),
  }),
  clauses: z.array(
    z.object({
      title: z.string(),
      category: categorySchema,
      detail: z.string(),
      evidence: z.string(),
    }),
  ),
  risks: z.array(
    z.object({
      title: z.string(),
      category: categorySchema,
      severity: severitySchema,
      explanation: z.string(),
      reviewAction: z.string(),
      evidence: z.string(),
    }),
  ),
  missingProvisions: z.array(
    z.object({
      title: z.string(),
      category: categorySchema,
      reason: z.string(),
      reviewQuestion: z.string(),
    }),
  ),
});

const questionAnswerSchema = z.object({
  answer: z.string(),
  evidence: z.array(z.string()),
});

const comparisonSchema = z.object({
  summary: z.string(),
  changes: z.array(
    z.object({
      type: z.enum(["added", "removed", "modified"]),
      title: z.string(),
      category: categorySchema,
      severity: z.enum(["high", "medium", "low", "none"]),
      explanation: z.string(),
      reviewAction: z.string(),
      oldEvidence: z.string().nullable(),
      newEvidence: z.string().nullable(),
    }),
  ),
});

export interface SourceEvidence {
  quote: string;
  start: number;
  end: number;
}

type ParsedAnalysis = z.infer<typeof contractAnalysisSchema>;
type ParsedQuestionAnswer = z.infer<typeof questionAnswerSchema>;
type ParsedComparison = z.infer<typeof comparisonSchema>;

export type VerifiedClause = Omit<ParsedAnalysis["clauses"][number], "evidence"> & {
  evidence: SourceEvidence;
};

export type VerifiedRisk = Omit<ParsedAnalysis["risks"][number], "evidence"> & {
  evidence: SourceEvidence;
};

export interface ContractAnalysis {
  summary: ParsedAnalysis["summary"];
  clauses: VerifiedClause[];
  risks: VerifiedRisk[];
  missingProvisions: ParsedAnalysis["missingProvisions"];
}

export interface VerifiedQuestionAnswer {
  answer: string;
  evidence: SourceEvidence[];
}

export type VerifiedChange = Omit<ParsedComparison["changes"][number], "oldEvidence" | "newEvidence"> & {
  oldEvidence: SourceEvidence | null;
  newEvidence: SourceEvidence | null;
};

export interface ContractComparison {
  summary: string;
  changes: VerifiedChange[];
}

interface NormalizedText {
  value: string;
  starts: number[];
  ends: number[];
}

function normalizeWithOffsets(source: string): NormalizedText {
  let value = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let index = 0;

  while (index < source.length) {
    const character = source[index];
    if (character === undefined) break;

    if (/\s/.test(character)) {
      const start = index;
      while (index < source.length && /\s/.test(source[index] ?? "")) index += 1;
      if (value.length > 0 && value[value.length - 1] !== " ") {
        value += " ";
        starts.push(start);
        ends.push(index);
      }
      continue;
    }

    value += character;
    starts.push(index);
    index += 1;
    ends.push(index);
  }

  return { value, starts, ends };
}

function normalizeQuote(quote: string): string {
  return quote.replace(/\s+/g, " ").trim();
}

export function verifyEvidence(source: string, quote: string): SourceEvidence | null {
  const expected = normalizeQuote(quote);
  if (!expected) return null;

  const normalized = normalizeWithOffsets(source);
  const matchIndex = normalized.value.indexOf(expected);
  if (matchIndex < 0) return null;

  const lastIndex = matchIndex + expected.length - 1;
  const start = normalized.starts[matchIndex];
  const end = normalized.ends[lastIndex];
  if (start === undefined || end === undefined) return null;

  return { quote: source.slice(start, end).trim(), start, end };
}

function verifyItems<T extends { category: string; title: string; evidence: string }>(
  items: T[],
  source: string,
): Array<Omit<T, "evidence"> & { evidence: SourceEvidence }> {
  const seen = new Set<string>();
  const verified: Array<Omit<T, "evidence"> & { evidence: SourceEvidence }> = [];

  for (const item of items) {
    const evidence = verifyEvidence(source, item.evidence);
    if (!evidence) continue;

    const key = `${item.category}:${evidence.start}:${evidence.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    verified.push({ ...item, evidence });
  }

  return verified;
}

export function parseVerifiedAnalysis(value: unknown, source: string): ContractAnalysis {
  const parsed = contractAnalysisSchema.parse(value);
  return {
    summary: parsed.summary,
    clauses: verifyItems(parsed.clauses, source),
    risks: verifyItems(parsed.risks, source),
    missingProvisions: parsed.missingProvisions,
  };
}

export function parseVerifiedAnswer(value: unknown, source: string): VerifiedQuestionAnswer {
  const parsed: ParsedQuestionAnswer = questionAnswerSchema.parse(value);
  const evidence = parsed.evidence.flatMap((quote) => {
    const verified = verifyEvidence(source, quote);
    return verified ? [verified] : [];
  });

  if (evidence.length === 0) {
    return {
      answer: "I couldn't find enough exact supporting text in this document to answer confidently.",
      evidence: [],
    };
  }

  return { answer: parsed.answer, evidence };
}

export function parseVerifiedComparison(
  value: unknown,
  originalText: string,
  revisedText: string,
): ContractComparison {
  const parsed: ParsedComparison = comparisonSchema.parse(value);
  const changes = parsed.changes.flatMap((change): VerifiedChange[] => {
    const oldEvidence = change.oldEvidence ? verifyEvidence(originalText, change.oldEvidence) : null;
    const newEvidence = change.newEvidence ? verifyEvidence(revisedText, change.newEvidence) : null;
    const isSupported =
      (change.type === "added" && change.oldEvidence === null && newEvidence !== null) ||
      (change.type === "removed" && oldEvidence !== null && change.newEvidence === null) ||
      (change.type === "modified" && oldEvidence !== null && newEvidence !== null);

    return isSupported ? [{ ...change, oldEvidence, newEvidence }] : [];
  });

  return { summary: parsed.summary, changes };
}