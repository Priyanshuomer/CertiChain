import { createFileRoute } from "@tanstack/react-router";
import { OrgPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/org/signature")({
  head: () => pageHead("Signed vouchers - CertiChain", "Create or redeem off-chain signed mint vouchers.", true),
  component: Page,
});

function Page() {
  return <OrgPage section="signature" />;
}
