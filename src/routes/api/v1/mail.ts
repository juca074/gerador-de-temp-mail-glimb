import { createFileRoute } from "@tanstack/react-router";
import { apiPreflightResponse, mailResponse, withApiCors } from "@/lib/mail-handlers.server";

export const Route = createFileRoute("/api/v1/mail")({
  server: {
    handlers: {
      OPTIONS: () => apiPreflightResponse(),
      POST: ({ request }) => withApiCors(mailResponse(request, true)),
    },
  },
});
