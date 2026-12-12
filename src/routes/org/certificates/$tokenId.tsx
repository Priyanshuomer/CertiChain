import { createFileRoute } from "@tanstack/react-router";
import { OrgPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/org/certificates/$tokenId")({
  head: ({ params }) => pageHead(`Issued certificate #${params.tokenId} - CertiChain`, "Inspect and manage a certificate your organisation issued.", true),
  component: Page,
});

function Page() {
  const { tokenId } = Route.useParams();
  return <OrgPage tokenId={tokenId} />;
}
