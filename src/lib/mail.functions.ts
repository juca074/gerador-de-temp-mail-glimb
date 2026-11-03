import { createServerFn } from "@tanstack/react-start";

type Addr = { username: string; domain: string };
const addr = (i: Addr) => ({ username: String(i.username ?? ""), domain: String(i.domain ?? "") });

export const getDomains = createServerFn({ method: "GET" }).handler(async () => {
  const { fetchDomains } = await import("./mailhihi.server");
  return fetchDomains();
});

export const listMessages = createServerFn({ method: "POST" })
  .inputValidator(addr)
  .handler(async ({ data }) => {
    const m = await import("./mailhihi.server");
    const a = await m.assertAddress(data.username, data.domain);
    return m.fetchMessages(a.username, a.domain);
  });

export const getMessage = createServerFn({ method: "POST" })
  .inputValidator((i: Addr & { id: string }) => ({ ...addr(i), id: String(i.id ?? "") }))
  .handler(async ({ data }) => {
    const m = await import("./mailhihi.server");
    const a = await m.assertAddress(data.username, data.domain);
    return m.fetchMessage(a.username, a.domain, data.id);
  });
