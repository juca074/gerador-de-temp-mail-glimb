import { createFileRoute } from "@tanstack/react-router";
import { authorizeApiRequest, json } from "@/lib/api-auth.server";
import { assertAddress, fetchMessage, fetchMessages } from "@/lib/mailhihi.server";

export const Route = createFileRoute("/api/public/v1/messages")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const denied = await authorizeApiRequest(request);
        if (denied) return denied;
        const url = new URL(request.url);
        const [username = "", domain = ""] = (url.searchParams.get("address") ?? "").split("@");
        const id = url.searchParams.get("id");
        try {
          const a = await assertAddress(username, domain);
          if (id) return json({ message: await fetchMessage(a.username, a.domain, id) });
          return json({ address: `${a.username}@${a.domain}`, messages: await fetchMessages(a.username, a.domain) });
        } catch (e) {
          return json({ error: (e as Error).message }, 400);
        }
      },
    },
  },
});
