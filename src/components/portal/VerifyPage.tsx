import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ethers } from "ethers";
import { Copy, Download, Search } from "lucide-react";
import { toast } from "sonner";
import { CertificatePreview } from "@/components/certi/CertificatePreview";
import { EmptyState } from "@/components/certi/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMounted } from "@/hooks/use-mounted";
import { CONFIG, explorerTokenUrl, verifyUrl } from "@/config/contracts";
import { fetchOrgCertificates, fetchStudentCertificates, isDemoMode } from "@/lib/chain";
import { copyText } from "@/lib/format";
import { getRecentVerifications, pushRecentVerification, type RecentVerify } from "@/lib/recent";
import { PortalPage } from "./Guards";
import { QrScanner, QrScannerPlaceholder } from "./QrScanner";
import { CertificateGrid, PageTitle, QueryError, useCertificate, useCertificateList } from "./shared";

export function VerifyPage({ tokenId }: { tokenId?: string }) {
  const navigate = useNavigate();
  const mounted = useMounted();
  // The URL is the source of truth, so links to another ID update the result.
  const submittedId = tokenId && /^\d+$/.test(tokenId) ? Number(tokenId) : null;
  const [mode, setMode] = useState("id");
  const [idInput, setIdInput] = useState(tokenId ?? "");
  const [address, setAddress] = useState("");
  const [submittedAddress, setSubmittedAddress] = useState("");
  const [scanActive, setScanActive] = useState(false);
  const [recent, setRecent] = useState<RecentVerify[]>([]);

  useEffect(() => { setIdInput(tokenId ?? ""); }, [tokenId]);
  useEffect(() => { setRecent(getRecentVerifications()); }, []);

  const result = useCertificate(submittedId);
  const title = result.metadata?.name;
  useEffect(() => {
    if (submittedId !== null && result.data) {
      pushRecentVerification({ tokenId: submittedId, ts: Date.now(), ...(title ? { title } : {}) });
      setRecent(getRecentVerifications());
    }
  }, [submittedId, result.data, title]);

  const walletMode = mode === "student" || mode === "org";
  const ids = useQuery({
    queryKey: ["public-wallet-certs", mode, submittedAddress],
    enabled: walletMode && !!submittedAddress,
    queryFn: () => (mode === "student" ? fetchStudentCertificates(submittedAddress) : fetchOrgCertificates(submittedAddress)),
    staleTime: 20_000,
  });
  const list = useCertificateList(ids.data ?? [], 12);

  const startVerify = () => {
    const id = idInput.trim();
    if (!/^\d+$/.test(id)) {
      toast.error("Enter a numeric certificate ID.");
      return;
    }
    void navigate({ to: "/verify/$tokenId", params: { tokenId: String(Number(id)) } });
  };

  const handleScan = (value: string) => {
    const match = value.match(/\/verify\/(\d+)/) ?? value.match(/^(\d+)$/);
    if (!match?.[1]) {
      toast.error("That QR code is not a CertiChain certificate link.");
      return;
    }
    setScanActive(false);
    void navigate({ to: "/verify/$tokenId", params: { tokenId: match[1] } });
  };

  const changeMode = (next: string) => {
    setMode(next);
    setSubmittedAddress("");
    setScanActive(false);
  };

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const a = address.trim();
    if (!ethers.isAddress(a)) {
      toast.error("Enter a valid wallet address.");
      return;
    }
    setSubmittedAddress(a);
  };

  const showExplorer = mounted && !isDemoMode();

  const walletTab = (empty: string) => (
    <>
      <form className="flex max-w-xl gap-2" onSubmit={search}>
        <Input aria-label="Wallet address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="0x… wallet address" />
        <Button type="submit" className="gap-2"><Search className="size-4" />Search</Button>
      </form>
      {mode === "org" ? <p className="mt-3 text-xs text-muted-foreground">Latest issued certificates first.</p> : null}
      {submittedAddress ? (
        ids.isError ? (
          <QueryError onRetry={() => void ids.refetch()} />
        ) : (
          <CertificateGrid
            list={list}
            to="/verify/$tokenId"
            empty={<EmptyState className="mt-6" title="No certificates found" description={empty} />}
          />
        )
      ) : null}
    </>
  );

  return (
    <PortalPage wide>
      <PageTitle eyebrow="Public registry" title="Verify a certificate" text="Check a credential directly against the chain, without connecting a wallet." />
      <Tabs value={mode} onValueChange={changeMode}>
        <TabsList className="mb-6 flex h-auto flex-wrap justify-start">
          <TabsTrigger value="id">Certificate ID</TabsTrigger>
          <TabsTrigger value="student">Student wallet</TabsTrigger>
          <TabsTrigger value="org">Organisation wallet</TabsTrigger>
          <TabsTrigger value="scan">Scan QR</TabsTrigger>
        </TabsList>

        <TabsContent value="id">
          <div className="flex max-w-xl gap-2">
            <Input
              aria-label="Certificate ID"
              inputMode="numeric"
              value={idInput}
              onChange={(e) => setIdInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && startVerify()}
              placeholder="Enter certificate ID"
            />
            <Button onClick={startVerify} className="gap-2"><Search className="size-4" />Verify</Button>
          </div>
          {submittedId !== null ? (
            <div className="mt-6">
              {result.isLoading ? (
                <Card><CardContent className="space-y-3 p-8"><Skeleton className="h-6 w-1/3" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></CardContent></Card>
              ) : result.isError ? (
                <QueryError onRetry={() => void result.refetch()} />
              ) : result.data ? (
                <>
                  <CertificatePreview cert={result.data} meta={result.metadata} chainLabel={CONFIG.chainName} />
                  <div className="mt-4 flex flex-wrap gap-2 print:hidden">
                    <Button
                      variant="outline"
                      className="gap-2"
                      onClick={async () => {
                        if (await copyText(verifyUrl(submittedId))) toast.success("Verification link copied");
                        else toast.error("Couldn't copy the link");
                      }}
                    >
                      <Copy className="size-4" />Copy share link
                    </Button>
                    <Button variant="outline" className="gap-2" onClick={() => window.print()}>
                      <Download className="size-4" />Print / save PDF
                    </Button>
                    {showExplorer ? (
                      <a href={explorerTokenUrl(submittedId)} target="_blank" rel="noreferrer">
                        <Button variant="outline">View on explorer</Button>
                      </a>
                    ) : null}
                  </div>
                </>
              ) : (
                <EmptyState icon={<Search className="size-6" />} title={`Certificate #${submittedId} not found`} description="No certificate is recorded under this ID." />
              )}
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="student">{walletTab("This wallet holds no certificates.")}</TabsContent>
        <TabsContent value="org">{walletTab("This organisation hasn't issued any certificates.")}</TabsContent>
        <TabsContent value="scan">
          {scanActive ? <QrScanner active onScan={handleScan} /> : <QrScannerPlaceholder onEnable={() => setScanActive(true)} />}
        </TabsContent>
      </Tabs>

      {recent.length > 0 ? (
        <section className="mt-10 border-t border-border pt-6 print:hidden">
          <h2 className="font-semibold">Recent checks</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {recent.map((item) => (
              <Link key={item.tokenId} to="/verify/$tokenId" params={{ tokenId: String(item.tokenId) }}>
                <Button variant="outline" size="sm">{item.title ?? `Certificate #${item.tokenId}`}</Button>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </PortalPage>
  );
}