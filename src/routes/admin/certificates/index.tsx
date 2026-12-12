import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/certificates/")({
  head: () => pageHead("All certificates - CertiChain", "Global certificate management with revoke and reinstate.", true),
  component: Page,
});

function Page() {
  return <AdminPage section="certificates" />;
}
