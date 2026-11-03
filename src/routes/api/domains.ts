import { createFileRoute } from "@tanstack/react-router";
import { domainsResponse } from "@/lib/mail-handlers.server";

export const Route = createFileRoute("/api/domains")({
  server: { handlers: { GET: () => domainsResponse() } },
});
