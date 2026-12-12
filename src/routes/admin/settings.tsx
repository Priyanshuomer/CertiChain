import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/settings")({
  head: () => pageHead("Settings - CertiChain", "Update the registry address used by the NFT contract.", true),
  component: Page,
});

function Page() {
  return <AdminPage section="settings" />;
}
