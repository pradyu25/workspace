import { describe, expect, it } from "vitest";
import { extractSmartTokens } from "@/lib/domain/mentions";

describe("extractSmartTokens", () => {
  it("extracts unique lowercase @mentions and uppercase #PROJECT-CODE refs", () => {
    const text = "Hey @Alice and @bob.smith, check #PRJ-12 and #web-404 plus @alice again.";
    const res = extractSmartTokens(text);
    expect(res.mentions).toEqual(["alice", "bob.smith"]);
    expect(res.projectCodes).toEqual(["PRJ-12", "WEB-404"]);
  });

  it("ignores emails and bare hashes", () => {
    const text = "Contact user@example.com or #notacode";
    const res = extractSmartTokens(text);
    expect(res.mentions).toEqual([]);
    expect(res.projectCodes).toEqual([]);
  });
});
