import { createFileRoute } from "@tanstack/react-router";
import { VerifyPage } from "@/components/portal/Pages";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/verify/")({
  head: () => pageHead("Verify a certificate - CertiChain", "Verify any soulbound certificate by ID, wallet or QR code. No wallet needed.", false),
  component: Page,
});

function Page() {
  return <VerifyPage />;
}
