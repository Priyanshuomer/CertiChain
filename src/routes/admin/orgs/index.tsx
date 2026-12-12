import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/orgs/")({
  head: () => pageHead("Organisations - CertiChain", "Register, approve and block issuing organisations.", true),
  component: Page,
});

function Page() {
  return <AdminPage section="orgs" />;
}
