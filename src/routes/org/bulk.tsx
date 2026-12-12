import { createFileRoute } from "@tanstack/react-router";
import { OrgPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/org/bulk")({
  head: () => pageHead("Bulk issue certificates - CertiChain", "Upload a CSV and issue certificates in batches of 25.", true),
  component: Page,
});

function Page() {
  return <OrgPage section="bulk" />;
}
