import { createFileRoute } from "@tanstack/react-router";

import { ContractWorkspace } from "@/components/contracts/ContractWorkspace";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI Contract Analysis | Source-Grounded Review" },
      {
        name: "description",
        content: "Upload a contract to extract key clauses, review potential risks, ask source-backed questions, compare versions, and export a report.",
      },
      { property: "og:title", content: "AI Contract Analysis | Source-Grounded Review" },
      {
        property: "og:description",
        content: "A contract review workspace for clause extraction, risk flags, document questions, comparisons, and reports.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ContractWorkspace,
});
