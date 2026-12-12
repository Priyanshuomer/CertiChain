import { createFileRoute } from "@tanstack/react-router";
import { OrgPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/org/")({
  head: () => pageHead("Organisation dashboard - CertiChain", "Issue and manage certificates for your organisation.", true),
  component: Page,
});

function Page() {
  return <OrgPage />;
}
