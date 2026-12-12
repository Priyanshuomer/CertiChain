import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/certificates/$tokenId")({
  head: ({ params }) =>
    pageHead(`Certificate #${params.tokenId} · CertiChain`, "Inspect and manage a certificate.", true),
  component: Page,
});

function Page() {
  const { tokenId } = Route.useParams();
  return <AdminPage tokenId={tokenId} />;
}