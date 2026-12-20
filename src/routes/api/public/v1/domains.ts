import { createFileRoute } from "@tanstack/react-router";
import { apiPreflightResponse, domainsResponse, withApiCors } from "@/lib/mail-handlers.server";

export const Route = createFileRoute("/api/public/v1/domains")({
  server: {
    handlers: {
      OPTIONS: () => apiPreflightResponse(),
      GET: ({ request }) => withApiCors(domainsResponse(request, true)),
    },
  },
});
