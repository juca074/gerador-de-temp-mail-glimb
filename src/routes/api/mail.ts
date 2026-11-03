import { createFileRoute } from "@tanstack/react-router";
import { mailResponse } from "@/lib/mail-handlers.server";

export const Route = createFileRoute("/api/mail")({
  server: { handlers: { POST: ({ request }) => mailResponse(request) } },
});
