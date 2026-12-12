import { createFileRoute } from "@tanstack/react-router";
import { OrgPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/org/mint")({
  head: () => pageHead("Issue a certificate - CertiChain", "Mint a single soulbound certificate with a live preview.", true),
  component: Page,
});

function Page() {
  return <OrgPage section="mint" />;
}
