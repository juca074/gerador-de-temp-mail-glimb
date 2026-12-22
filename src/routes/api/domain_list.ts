import { createFileRoute } from "@tanstack/react-router";
import { compatDomainListResponse, compatPreflightResponse } from "@/lib/mailhihi-compat.server";

// Same path and format as the MailHiHi API, for Glimb Mail's own domains.
export const Route = createFileRoute("/api/domain_list")({
  server: {
    handlers: {
      OPTIONS: () => compatPreflightResponse(),
      GET: () => compatDomainListResponse(),
    },
  },
});
