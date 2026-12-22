import { createFileRoute } from "@tanstack/react-router";
import { inboundEmailResponse } from "@/lib/inbound-mail.server";

// Called only by the Cloudflare Email Worker of our own domains; the handler verifies its signature.
export const Route = createFileRoute("/api/public/v1/inbound-email")({
  server: { handlers: { POST: ({ request }) => inboundEmailResponse(request) } },
});
