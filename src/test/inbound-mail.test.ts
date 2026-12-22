// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = {
  id: number;
  domain: string;
  username: string;
  sender: string;
  subject: string;
  html: string;
  received_at: string;
};
const db = vi.hoisted(() => ({ rows: [] as Row[], stored: [] as Record<string, string>[] }));

vi.mock("@/integrations/supabase/client.server", () => {
  const query = () => {
    const filters: [string, unknown][] = [];
    let since = "";
    const run = () =>
      db.rows.filter(
        (row) =>
          filters.every(([column, value]) => row[column as keyof Row] === value) &&
          row.received_at >= since,
      );
    const builder = {
      select: () => builder,
      eq: (column: string, value: unknown) => (filters.push([column, value]), builder),
      gte: (_column: string, value: string) => ((since = value), builder),
      order: () => builder,
      limit: () => builder,
      abortSignal: () => builder,
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (resolve: (value: { data: Row[]; error: null }) => unknown) =>
        resolve({ data: run(), error: null }),
    };
    return builder;
  };
  return {
    supabaseAdmin: {
      from: query,
      rpc: (_name: string, args: Record<string, string>) => ({
        abortSignal: async () => (db.stored.push(args), { data: "stored", error: null }),
      }),
    },
  };
});
vi.mock("@/lib/api-auth.server", () => ({ authorizeApiRequest: vi.fn(async () => null) }));

import { inboundEmailResponse } from "@/lib/inbound-mail.server";
import { mailResponse } from "@/lib/mail-handlers.server";
import { compatDomainListResponse, compatMessagesResponse } from "@/lib/mailhihi-compat.server";

const hex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
const base64 = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));

const RAW = [
  "From: Meta <notification@facebookmail.com>",
  "To: bm-abc123@glimbmail.app",
  "Subject: Convite para o Business Manager",
  "Content-Type: text/html; charset=utf-8",
  "",
  '<p>Aceite: <a href="https://business.facebook.com/invite/1">abrir</a></p><script>alert(1)</script>',
].join("\r\n");

async function signedRequest(
  recipient: string,
  options: { timestamp?: number; tamper?: boolean } = {},
) {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const body = new TextEncoder().encode(RAW);
  const timestamp = String(options.timestamp ?? Date.now());
  const sender = "bounce@facebookmail.com";
  const digest = hex(await crypto.subtle.digest("SHA-256", body));
  const signature = await crypto.subtle.sign(
    { name: "Ed25519" },
    pair.privateKey,
    new TextEncoder().encode(`${timestamp}\n${recipient}\n${sender}\n${digest}`),
  );
  const request = new Request("https://glimb.example/api/public/v1/inbound-email", {
    method: "POST",
    headers: {
      "X-Glimb-Timestamp": timestamp,
      "X-Glimb-Recipient": encodeURIComponent(recipient),
      "X-Glimb-Sender": encodeURIComponent(sender),
      "X-Glimb-Signature": base64(signature),
    },
    body: options.tamper ? `${RAW} extra` : body,
  });
  return { request, publicKey: base64(await crypto.subtle.exportKey("raw", pair.publicKey)) };
}

const row = (more: Partial<Row>): Row => ({
  id: 7,
  domain: "glimbmail.app",
  username: "bm-abc123",
  sender: "Meta <notification@facebookmail.com>",
  subject: "Convite",
  html: "<p>oi</p>",
  received_at: new Date().toISOString(),
  ...more,
});

beforeEach(() => {
  db.rows = [];
  db.stored = [];
  vi.stubGlobal("fetch", vi.fn());
});

describe("receiving mail for glimbmail.app", () => {
  it("stores a signed message with sanitized HTML that keeps the invite link", async () => {
    const { request, publicKey } = await signedRequest("BM-abc123@glimbmail.app");
    expect((await inboundEmailResponse(request, publicKey)).status).toBe(200);
    expect(db.stored).toHaveLength(1);
    const stored = db.stored[0]!;
    expect(stored["_username"]).toBe("bm-abc123");
    expect(stored["_domain"]).toBe("glimbmail.app");
    expect(stored["_subject"]).toBe("Convite para o Business Manager");
    expect(stored["_sender"]).toBe("Meta <notification@facebookmail.com>");
    expect(stored["_html"]).toContain('href="https://business.facebook.com/invite/1"');
    expect(stored["_html"]).not.toContain("script");
  });
  it("stores nothing when the signature is from another key, the body changed or it is stale", async () => {
    const other = await signedRequest("a@glimbmail.app");
    const { request } = await signedRequest("a@glimbmail.app");
    expect((await inboundEmailResponse(request, other.publicKey)).status).toBe(401);
    const tampered = await signedRequest("a@glimbmail.app", { tamper: true });
    expect((await inboundEmailResponse(tampered.request, tampered.publicKey)).status).toBe(401);
    const stale = await signedRequest("a@glimbmail.app", { timestamp: Date.now() - 6 * 60_000 });
    expect((await inboundEmailResponse(stale.request, stale.publicKey)).status).toBe(401);
    const unsigned = new Request("https://glimb.example/x", { method: "POST", body: RAW });
    expect((await inboundEmailResponse(unsigned)).status).toBe(401);
    expect(db.stored).toHaveLength(0);
  });
  it("refuses addresses of domains that are not ours", async () => {
    const { request, publicKey } = await signedRequest("a@mailhihi.com");
    expect((await inboundEmailResponse(request, publicKey)).status).toBe(422);
    expect(db.stored).toHaveLength(0);
  });
});

describe("reading glimbmail.app inboxes", () => {
  const mail = (body: unknown) =>
    new Request("https://glimb.example/api/mail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  it("reads the inbox from our database without calling MailHiHi, only for that address", async () => {
    db.rows = [row({}), row({ id: 8, username: "outro-cliente", subject: "Outro" })];
    const list = await mailResponse(mail({ username: "bm-abc123", domain: "glimbmail.app" }));
    expect(list.status).toBe(200);
    const body = (await list.json()) as { messages: { id: string; subject: string }[] };
    expect(body.messages.map((message) => message.id)).toEqual(["7"]);
    const foreign = await mailResponse(
      mail({ username: "bm-abc123", domain: "glimbmail.app", id: "8" }),
    );
    expect(foreign.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("returns only the messages from `since` onwards during the every-second check", async () => {
    db.rows = [
      row({ id: 7, received_at: new Date(Date.now() - 120_000).toISOString() }),
      row({ id: 9, received_at: new Date(Date.now() - 5_000).toISOString() }),
    ];
    const since = new Date(Date.now() - 60_000).toISOString().slice(0, 19).replace("T", " ");
    const ids = async (body: Record<string, string>) =>
      (
        (await (await mailResponse(mail(body))).json()) as { messages: { id: string }[] }
      ).messages.map((message) => message.id);
    const inbox = { username: "bm-abc123", domain: "glimbmail.app" };
    expect(await ids({ ...inbox, since })).toEqual(["9"]);
    expect(await ids({ ...inbox, since: "ontem" })).toEqual(["7", "9"]);
  });
});

describe("API in the MailHiHi format", () => {
  const form = (body: string) =>
    new Request("https://glimb.example/messages", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  it("lists our domain like /api/domain_list", async () => {
    expect(await compatDomainListResponse().json()).toEqual({
      status: "success",
      data: [{ domain_name: "glimbmail.app" }],
    });
  });
  it("answers /messages with result + server_time, and the HTML as a JSON string for an id", async () => {
    db.rows = [row({ received_at: "2026-12-21T08:45:21.000Z" })];
    vi.useFakeTimers({ now: new Date("2026-12-21T08:50:00.000Z"), toFake: ["Date"] });
    try {
      const list = await compatMessagesResponse(form("username=bm-abc123&domain=glimbmail.app"));
      expect(await list.json()).toEqual({
        result: [
          {
            id: "7",
            subject: "Convite",
            from: "Meta <notification@facebookmail.com>",
            date: "2026-12-21 08:45:21",
          },
        ],
        server_time: "2026-12-21 08:50:00",
      });
      const newer = await compatMessagesResponse(
        form("username=bm-abc123&domain=glimbmail.app&update=2026-12-21 08:46:00"),
      );
      expect(((await newer.json()) as { result: unknown[] }).result).toEqual([]);
      const detail = await compatMessagesResponse(
        form("id=7&username=bm-abc123&domain=glimbmail.app"),
      );
      expect(await detail.json()).toBe("<p>oi</p>");
    } finally {
      vi.useRealTimers();
    }
  });
  it("refuses domains that are not ours", async () => {
    const response = await compatMessagesResponse(form("username=a&domain=mailhihi.com"));
    expect(response.status).toBe(400);
  });
});

describe("domain list", () => {
  it("adds glimbmail.app after the provider's domains", async () => {
    vi.doMock("@/lib/mailhihi.server", async (original) => ({
      ...(await original<typeof import("@/lib/mailhihi.server")>()),
      getMailDomains: async () => ["mailhihi.com"],
    }));
    vi.resetModules();
    const handlers = await import("@/lib/mail-handlers.server");
    const response = await handlers.domainsResponse();
    expect(((await response.json()) as { domains: string[] }).domains).toEqual([
      "mailhihi.com",
      "glimbmail.app",
    ]);
    vi.doUnmock("@/lib/mailhihi.server");
  });
});
