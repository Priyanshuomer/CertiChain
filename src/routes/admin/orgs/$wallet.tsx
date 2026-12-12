import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/orgs/$wallet")({
  head: ({ params }) => pageHead(`Organisation ${params.wallet.slice(0, 8)}... - CertiChain`, "Organisation details and status management.", true),
  component: Page,
});

function Page() {
  const { wallet } = Route.useParams();
  return <AdminPage wallet={wallet} />;
}
