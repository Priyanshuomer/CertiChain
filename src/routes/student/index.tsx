import { createFileRoute } from "@tanstack/react-router";
import { StudentPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/student/")({
  head: () => pageHead("My certificates - CertiChain", "View and share every certificate held by your wallet.", true),
  component: Page,
});

function Page() {
  return <StudentPage />;
}
