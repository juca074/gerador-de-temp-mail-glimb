import { createFileRoute } from "@tanstack/react-router";
import { domainsResponse } from "@/lib/mail-handlers.server";

export const Route = createFileRoute("/api/public/v1/domains")({
  server: {
    handlers: {
      GET: ({ request }) => domainsResponse(request, true),
    },
  },
});
