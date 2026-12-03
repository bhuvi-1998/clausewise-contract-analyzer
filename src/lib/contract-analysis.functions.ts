import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  analyzeContractDocument,
  answerContractQuestion,
  compareContractDocuments,
} from "@/lib/contract-ai.server";

const documentSchema = z.object({
  title: z.string().min(1).max(240),
  text: z.string().min(1).max(120_000),
});

export const analyzeContract = createServerFn({ method: "POST" })
  .inputValidator((input) => documentSchema.parse(input))
  .handler(async ({ data }) => analyzeContractDocument(data.title, data.text));

export const askContractQuestion = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    documentSchema.extend({ question: z.string().trim().min(1).max(1_500) }).parse(input),
  )
  .handler(async ({ data }) => answerContractQuestion(data.title, data.text, data.question));

export const compareContractVersions = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        originalTitle: z.string().min(1).max(240),
        originalText: z.string().min(1).max(120_000),
        revisedTitle: z.string().min(1).max(240),
        revisedText: z.string().min(1).max(120_000),
      })
      .parse(input),
  )
  .handler(async ({ data }) =>
    compareContractDocuments(
      data.originalTitle,
      data.originalText,
      data.revisedTitle,
      data.revisedText,
    ),
  );