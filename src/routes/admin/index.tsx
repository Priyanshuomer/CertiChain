import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/")({
  head: () => pageHead("Admin control room - CertiChain", "Contract ownership, network stats and activity.", true),
  component: Page,
});

function Page() {
  return <AdminPage />;
}
