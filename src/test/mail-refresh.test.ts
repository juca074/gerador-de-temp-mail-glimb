import { describe, expect, it } from "vitest";
import { autoRefreshExpired, refreshIntervalSeconds } from "@/lib/inbound-domains";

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
  it("stops own-domain automatic queries exactly after 30 minutes", () => {
    expect(autoRefreshExpired("glimbmail.app", activated, activated + 30 * MINUTE - 1)).toBe(false);
    expect(autoRefreshExpired("glimbmail.app", activated, activated + 30 * MINUTE)).toBe(true);
    expect(autoRefreshExpired("glimbmail.app", activated, activated + 60 * MINUTE)).toBe(true);
  });
  it("allows a new 30-minute window after manual reactivation", () => {
    const now = activated + 40 * MINUTE;
    expect(autoRefreshExpired("glimbmail.app", activated, now)).toBe(true);
    expect(autoRefreshExpired("glimbmail.app", now, now)).toBe(false);
    expect(refreshIntervalSeconds("glimbmail.app", now, now)).toBe(1);
  });
  it("does not change the automatic-query lifetime of other providers", () => {
    expect(autoRefreshExpired("mailhihi.com", activated, activated + 60 * MINUTE)).toBe(false);
  });
});
