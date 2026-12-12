import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, BadgeCheck, Building2, GraduationCap, Search, ShieldCheck, ScanBarcode, FileCheck2, DatabaseZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { StatCard, StatCardSkeleton } from "@/components/certi/StatCard";
import { useMounted } from "@/hooks/use-mounted";
import { fetchStats, isDemoMode } from "@/lib/chain";
import { pageHead } from "@/lib/seo";
import { CONFIG, contractsConfigured } from "@/config/contracts";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "CertiChain: verify soulbound certificates in seconds",
      "Verify any on-chain certificate instantly. No wallet needed. Tamper-proof, non-transferable credentials issued by approved organisations."
    ),
  component: Landing,
});

function Landing() {
  const navigate = useNavigate();
  const mounted = useMounted();
  const [tokenId, setTokenId] = useState("");
  const demo = mounted && isDemoMode();

  const stats = useQuery({ queryKey: ["stats"], queryFn: fetchStats, staleTime: 20_000 });

  const go = () => {
    const id = tokenId.trim();
    if (/^\d+$/.test(id)) void navigate({ to: "/verify/$tokenId", params: { tokenId: String(Number(id)) } });
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
      <section className="mx-auto flex max-w-3xl flex-col items-center text-center">
        {mounted ? (
          <span className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
            <span className={`size-1.5 rounded-full ${demo ? "bg-warning" : "bg-success"}`} />
            {demo ? "Demo mode: mock data until contracts are configured" : `Live on ${CONFIG.chainName}`}
          </span>
        ) : (
          <span className="mb-4 h-6" />
        )}
        <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-foreground sm:text-5xl">
          Verify any certificate in seconds.
          <span className="text-gradient"> No wallet needed.</span>
        </h1>
        <p className="mt-4 max-w-xl text-base text-muted-foreground">
          Certificates issued through CertiChain are soulbound NFTs: non-transferable, tamper-proof and readable straight from the blockchain by anyone.
        </p>
        <div className="mt-8 flex w-full max-w-md items-center gap-2">
          <Input
            value={tokenId}
            onChange={(e) => setTokenId(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && go()}
            placeholder="Enter a certificate ID, e.g. 12"
            inputMode="numeric"
            aria-label="Certificate ID"
          />
          <Button onClick={go} className="gap-2 bg-gradient-primary text-primary-foreground shadow-elegant hover:opacity-90">
            <Search className="size-4" /> Verify
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Link to="/verify">
            <Button variant="outline" className="gap-2">
              <ShieldCheck className="size-4" /> Verify a certificate
            </Button>
          </Link>
          <Link to="/org">
            <Button variant="outline" className="gap-2">
              <Building2 className="size-4" /> Issue certificates (organisations)
            </Button>
          </Link>
        </div>
      </section>

      <section className="mt-14 grid gap-4 sm:grid-cols-3">
        {stats.isLoading ? (
          Array.from({ length: 3 }).map((_, i) => <StatCardSkeleton key={i} />)
        ) : (
          <>
            <StatCard label="Certificates on-chain" value={stats.data?.totalMinted ?? "—"} icon={<FileCheck2 className="size-5" />} />
            <StatCard label="Registered organisations" value={stats.data?.totalOrgs ?? "—"} icon={<Building2 className="size-5" />} />
            <StatCard label="Approved to issue" value={stats.data?.approvedOrgs ?? "—"} icon={<BadgeCheck className="size-5" />} />
          </>
        )}
      </section>

      <section className="mt-14">
        <h2 className="text-center font-display text-2xl font-bold tracking-tight text-foreground">How verification works</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { icon: Search, title: "1. Enter a certificate ID", text: "Type the ID, scan the QR code on the certificate, or follow a share link." },
            { icon: DatabaseZap, title: "2. Read from the blockchain", text: "The certificate's issuer, holder, expiry and revocation status are read directly from the smart contracts." },
            { icon: BadgeCheck, title: "3. Get an instant result", text: "A clear valid / revoked / expired verdict with the full on-chain details and certificate artwork." },
          ].map((s) => (
            <Card key={s.title} className="border-border/70 bg-card/70 shadow-sm">
              <CardContent className="p-6">
                <div className="mb-4 flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <s.icon className="size-5" aria-hidden />
                </div>
                <h3 className="font-semibold text-foreground">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-14 grid gap-4 md:grid-cols-3">
        {[
          { icon: ScanBarcode, title: "QR on every certificate", text: "Each certificate carries a QR code that opens its live verification page." },
          { icon: GraduationCap, title: "Student wallet", text: "Recipients collect and share their certificates, export PDFs and add them to LinkedIn." },
          { icon: Building2, title: "Organisation bulk issuing", text: "Approved orgs issue one or thousands of certificates, single mint or CSV bulk with retries." },
        ].map((f) => (
          <div key={f.title} className="flex gap-3 rounded-2xl border border-border/60 bg-card/40 p-5">
            <f.icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <div>
              <h3 className="text-sm font-semibold text-foreground">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="mt-14 rounded-3xl border border-border bg-gradient-to-br from-primary/10 via-card to-card p-8 text-center sm:p-12">
        <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">Holding a certificate?</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Open the student portal to see every certificate your wallet holds.
        </p>
        <Link to="/student" className="mt-5 inline-flex">
          <Button className="gap-2 bg-gradient-primary text-primary-foreground shadow-elegant hover:opacity-90">
            Open Student Portal <ArrowRight className="size-4" />
          </Button>
        </Link>
        {!contractsConfigured() ? (
          <p className="mt-4 text-xs text-muted-foreground">
            Demo mode is on. Set <code className="font-mono">VITE_REGISTRY_ADDRESS</code> and <code className="font-mono">VITE_NFT_ADDRESS</code> in <code className="font-mono">.env</code> to go live.
          </p>
        ) : null}
      </section>
    </div>
  );
}