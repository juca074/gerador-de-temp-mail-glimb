import { createFileRoute } from "@tanstack/react-router";
import {
  apiPreflightResponse,
  legacyMessagesResponse,
  withApiCors,
} from "@/lib/mail-handlers.server";

export const Route = createFileRoute("/api/public/v1/messages")({
  server: {
    handlers: {
      OPTIONS: () => apiPreflightResponse(),
      GET: ({ request }) => withApiCors(legacyMessagesResponse(request)),
    },
  },
});
