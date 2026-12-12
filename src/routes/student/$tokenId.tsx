import { createFileRoute } from "@tanstack/react-router";
import { StudentPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/student/$tokenId")({
  head: ({ params }) => pageHead(`My certificate #${params.tokenId} - CertiChain`, "View, print and share one of your certificates.", true),
  component: Page,
});

function Page() {
  const { tokenId } = Route.useParams();
  return <StudentPage tokenId={tokenId} />;
}
