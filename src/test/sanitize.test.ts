import { describe, expect, it } from "vitest";
import { sanitizeHtml, USERNAME_RE } from "@/lib/mailhihi.server";

describe("sanitizeHtml", () => {
  it("removes script tags", () => {
    expect(sanitizeHtml('<p>oi</p><script>alert(1)</script>')).toBe("<p>oi</p>");
  });
  it("removes inline event handlers", () => {
    expect(sanitizeHtml('<img src="a.png" onerror="alert(1)">')).not.toContain("onerror");
  });
  it("neutralizes javascript: links", () => {
    expect(sanitizeHtml('<a href="javascript:alert(1)">x</a>')).not.toContain("javascript");
  });
});

describe("username rule", () => {
  it("rejects uppercase and spaces", () => {
    expect(USERNAME_RE.test("Nome Teste")).toBe(false);
    expect(USERNAME_RE.test("nome.teste-1")).toBe(true);
  });
});
