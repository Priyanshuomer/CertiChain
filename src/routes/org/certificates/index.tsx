import { createFileRoute } from "@tanstack/react-router";
import { OrgPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/org/certificates/")({
  head: () => pageHead("Issued certificates - CertiChain", "Search, inspect and revoke certificates your organisation issued.", true),
  component: Page,
});

function Page() {
  return <OrgPage section="certificates" />;
}
