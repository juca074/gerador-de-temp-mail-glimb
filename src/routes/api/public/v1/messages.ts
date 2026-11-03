import { createFileRoute } from "@tanstack/react-router";
import { legacyMessagesResponse } from "@/lib/mail-handlers.server";

export const Route = createFileRoute("/api/public/v1/messages")({
  server: {
    handlers: {
      GET: ({ request }) => legacyMessagesResponse(request),
    },
  },
});
