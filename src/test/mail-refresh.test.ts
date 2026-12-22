import { describe, expect, it } from "vitest";
import { refreshIntervalSeconds } from "@/lib/inbound-domains";

const MINUTE = 60_000;
const activated = 1_800_000_000_000;

describe("inbox refresh pace", () => {
  it("checks glimbmail.app every second for 15 minutes after activation", () => {
    expect(refreshIntervalSeconds("glimbmail.app", activated, activated)).toBe(1);
    expect(refreshIntervalSeconds("glimbmail.app", activated, activated + 15 * MINUTE - 1)).toBe(1);
  });
  it("falls back to every 10 seconds once the 15 minutes have passed", () => {
    expect(refreshIntervalSeconds("glimbmail.app", activated, activated + 15 * MINUTE)).toBe(10);
    expect(refreshIntervalSeconds("glimbmail.app", activated, activated + 60 * MINUTE)).toBe(10);
  });
  it("starts the 15 minutes again when the address is reactivated", () => {
    const reactivated = activated + 40 * MINUTE;
    expect(refreshIntervalSeconds("glimbmail.app", reactivated, reactivated + MINUTE)).toBe(1);
  });
  it("keeps provider domains at 10 seconds, even right after activation", () => {
    expect(refreshIntervalSeconds("mailhihi.com", activated, activated)).toBe(10);
  });
});
