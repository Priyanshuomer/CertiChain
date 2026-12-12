import { createFileRoute } from "@tanstack/react-router";
import { AdminApplications } from "@/components/portal/AdminApplications";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/applications")({
  head: () => pageHead("Organisation applications - CertiChain", "Review and approve organisation applications.", true),
  component: AdminApplications,
});