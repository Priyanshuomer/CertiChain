import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, BadgeCheck, Copy, FileCheck2, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import { AddressChip } from "@/components/certi/AddressChip";
import { CertificatePreview } from "@/components/certi/CertificatePreview";
import { EmptyState } from "@/components/certi/EmptyState";
import { QRCodeCard } from "@/components/certi/QRCodeCard";
import { StatCard, StatCardSkeleton } from "@/components/certi/StatCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useWallet } from "@/hooks/use-wallet";
import { CONFIG, verifyUrl } from "@/config/contracts";
import { fetchStudentCertificates } from "@/lib/chain";
import { copyText, shortAddress } from "@/lib/format";
import { metaTitle } from "@/lib/metadata";
import { ConnectPrompt, PortalPage } from "./Guards";
import { CertificateGrid, PageTitle, QueryError, capitalize, useCertificate, useCertificateList } from "./shared";

export function StudentPage({ tokenId }: { tokenId?: string }) {
  const { address } = useWallet();
  if (!address) return <PortalPage><ConnectPrompt what="the student portal" /></PortalPage>;
  return tokenId ? <StudentDetail tokenId={tokenId} address={address} /> : <StudentList address={address} />;
}

function StudentList({ address }: { address: string }) {
  const ids = useQuery({
    queryKey: ["student-certificates", address],
    queryFn: () => fetchStudentCertificates(address),
    staleTime: 20_000,
  });
  const list = useCertificateList(ids.data ?? [], 60);
  const [filter, setFilter] = useState("all");
  const count = (s: string) => list.rows.filter((c) => c.status === s).length;

  return (
    <PortalPage wide>
      <PageTitle
        eyebrow="Student portal"
        title="My certificates"
        text={`Wallet ${shortAddress(address)} · certificates stay with their original recipient.`}
        action={<AddressChip address={address} />}
      />
      {ids.isError ? (
        <QueryError onRetry={() => void ids.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            {ids.isLoading || list.isLoading ? (
              Array.from({ length: 4 }, (_, i) => <StatCardSkeleton key={i} />)
            ) : (
              <>
                <StatCard label="Total" value={list.total} icon={<FileCheck2 className="size-5" />} />
                <StatCard label="Valid" value={count("valid")} icon={<BadgeCheck className="size-5" />} />
                <StatCard label="Expired" value={count("expired")} icon={<BadgeCheck className="size-5" />} />
                <StatCard label="Revoked" value={count("revoked")} icon={<BadgeCheck className="size-5" />} />
              </>
            )}
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold">My certificates</h2>
            <div className="flex gap-1">
              {["all", "valid", "expired", "revoked"].map((v) => (
                <Button key={v} size="sm" variant={filter === v ? "secondary" : "ghost"} onClick={() => setFilter(v)}>
                  {capitalize(v)}
                </Button>
              ))}
            </div>
          </div>
          <CertificateGrid
            list={list}
            to="/student/$tokenId"
            filter={(c) => filter === "all" || c.status === filter}
            empty={
              <EmptyState
                className="mt-5"
                icon={<GraduationCap className="size-6" />}
                title="No certificates yet"
                description="Share your wallet address with your institution to receive a certificate."
                action={
                  <Button
                    variant="outline"
                    className="gap-2"
                    onClick={async () => {
                      if (await copyText(address)) toast.success("Wallet address copied");
                    }}
                  >
                    <Copy className="size-4" />Copy wallet address
                  </Button>
                }
              />
            }
          />
        </>
      )}
    </PortalPage>
  );
}

function StudentDetail({ tokenId, address }: { tokenId: string; address: string }) {
  const certId = /^\d+$/.test(tokenId) ? Number(tokenId) : null;
  const detail = useCertificate(certId);
  const cert = detail.data;
  const back = (
    <Link to="/student">
      <Button variant="ghost" className="mb-5 gap-2 print:hidden"><ArrowLeft className="size-4" />My certificates</Button>
    </Link>
  );

  if (detail.isLoading) return <PortalPage wide>{back}<Skeleton className="h-96 rounded-2xl" /></PortalPage>;
  if (detail.isError) return <PortalPage wide>{back}<QueryError onRetry={() => void detail.refetch()} /></PortalPage>;
  if (!cert) return <PortalPage wide>{back}<EmptyState title="Certificate not found" description="No certificate exists under this ID." /></PortalPage>;
  if (cert.student.toLowerCase() !== address.toLowerCase())
    return (
      <PortalPage wide>
        {back}
        <EmptyState
          title="This certificate belongs to another wallet"
          description="You can still check its public details."
          action={<Link to="/verify/$tokenId" params={{ tokenId }}><Button>Open public verification</Button></Link>}
        />
      </PortalPage>
    );

  const title = metaTitle(detail.metadata, `Certificate #${tokenId}`);
  const issued = cert.mintedAt ? new Date(cert.mintedAt * 1000) : new Date();
  const linkedIn = `https://www.linkedin.com/profile/add?${new URLSearchParams({
    startTask: "CERTIFICATION_NAME",
    name: title,
    organizationName: detail.metadata?.issuer_name ?? "CertiChain",
    issueYear: String(issued.getUTCFullYear()),
    issueMonth: String(issued.getUTCMonth() + 1),
    certId: tokenId,
    certUrl: verifyUrl(tokenId),
  }).toString()}`;

  return (
    <PortalPage wide>
      {back}
      <CertificatePreview cert={cert} meta={detail.metadata} chainLabel={CONFIG.chainName} />
      <div className="mt-4 flex flex-wrap items-start gap-2 print:hidden">
        <Button variant="outline" onClick={() => window.print()}>Print / save PDF</Button>
        <Button
          variant="outline"
          onClick={async () => {
            if (await copyText(verifyUrl(tokenId))) toast.success("Link copied");
          }}
        >
          Copy verification link
        </Button>
        <a href={linkedIn} target="_blank" rel="noreferrer"><Button variant="outline">Add to LinkedIn</Button></a>
      </div>
      <div className="mt-4">
        <QRCodeCard value={verifyUrl(tokenId)} label="Verify this certificate" downloadName={`certificate-${tokenId}`} />
      </div>
    </PortalPage>
  );
}