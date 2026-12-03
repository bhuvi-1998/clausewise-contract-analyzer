import { describe, expect, it } from "vitest";

import { verifyEvidence } from "@/lib/contract-analysis";

describe("source evidence verification", () => {
  it("returns the original quote and character range when whitespace differs", () => {
    const source = "Fees are due within thirty\ncalendar days of receipt.";
    const evidence = verifyEvidence(source, "Fees are due within thirty calendar days of receipt.");

    expect(evidence).toEqual({
      quote: "Fees are due within thirty\ncalendar days of receipt.",
      start: 0,
      end: source.length,
    });
  });

  it("rejects quotations that do not appear in the source", () => {
    expect(verifyEvidence("The agreement starts on 1 January.", "The agreement ends on 31 December.")).toBeNull();
  });
});