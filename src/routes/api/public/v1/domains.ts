import { createFileRoute } from "@tanstack/react-router";
import { authorizeApiRequest, json } from "@/lib/api-auth.server";
import { fetchDomains } from "@/lib/mailhihi.server";

export const Route = createFileRoute("/api/public/v1/domains")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const denied = await authorizeApiRequest(request);
        if (denied) return denied;
        try {
          return json({ domains: await fetchDomains() });
        } catch (e) {
          return json({ error: (e as Error).message }, 502);
        }
      },
    },
  },
});
