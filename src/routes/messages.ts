import { createFileRoute } from "@tanstack/react-router";
import { compatMessagesResponse, compatPreflightResponse } from "@/lib/mailhihi-compat.server";

// Same path and format as the MailHiHi API, for Glimb Mail's own domains.
export const Route = createFileRoute("/messages")({
  server: {
    handlers: {
      OPTIONS: () => compatPreflightResponse(),
      POST: ({ request }) => compatMessagesResponse(request),
    },
  },
});
