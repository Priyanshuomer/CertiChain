import { createFileRoute } from "@tanstack/react-router";
import { VerifyPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/verify/$tokenId")({
  head: ({ params }) => pageHead(`Certificate #${params.tokenId} - CertiChain`, "Verify this on-chain soulbound certificate directly from the blockchain.", false),
  component: Page,
});

function Page() {
  const { tokenId } = Route.useParams();
  return <VerifyPage tokenId={tokenId} />;
}
