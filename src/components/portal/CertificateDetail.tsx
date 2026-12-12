import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Copy } from "lucide-react";
import { toast } from "sonner";
import { CertificatePreview } from "@/components/certi/CertificatePreview";
import { EmptyState } from "@/components/certi/EmptyState";
import { QRCodeCard } from "@/components/certi/QRCodeCard";
import { TxButton } from "@/components/certi/TxButton";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRoles } from "@/hooks/use-roles";
import { useWallet } from "@/hooks/use-wallet";
import { CONFIG, verifyUrl } from "@/config/contracts";
import { fetchEvents, writeReinstateCertificate } from "@/lib/chain";
import { copyText, formatDateTime } from "@/lib/format";
import { PortalPage } from "./Guards";
import { QueryError, useCertificate } from "./shared";
import { RevokeButton } from "./RevokeButton";

const KIND_LABEL: Record<string, string> = {
  CertificateMinted: "Minted",
  CertificateRevoked: "Revoked",
  CertificateReinstated: "Reinstated",
};

export function CertificateDetail({ tokenId, role }: { tokenId: string; role: "org" | "admin" }) {
  const certId = /^\d+$/.test(tokenId) ? Number(tokenId) : null;
  const query = useCertificate(certId);
  const { address } = useWallet();
  const roles = useRoles();
  const qc = useQueryClient();
  const events = useQuery({ queryKey: ["events"], queryFn: fetchEvents, staleTime: 20_000 });
  const refresh = () => qc.invalidateQueries();

  const back = (
    <Link to={role === "org" ? "/org/certificates" : "/admin/certificates"}>
      <Button variant="ghost" className="mb-5 gap-2 print:hidden"><ArrowLeft className="size-4" />Back</Button>
    </Link>
  );

  if (query.isLoading) return <PortalPage wide>{back}<Skeleton className="h-96 rounded-2xl" /></PortalPage>;
  if (query.isError) 
  {
    console.log(query);
    return <PortalPage wide>{back}<QueryError onRetry={() => void query.refetch()} /></PortalPage>;
  }
  const cert = query.data;
  if (!cert) return <PortalPage wide>{back}<EmptyState title="Certificate not found" description="No certificate exists under this ID." /></PortalPage>;

  const isIssuer = !!address && cert.org.toLowerCase() === address.toLowerCase();
  // Contract: the issuing org OR the NFT owner can revoke; only the NFT owner can reinstate.
  const canRevoke = !cert.revoked && (isIssuer || roles.isNftAdmin);
  const history = (events.data ?? []).filter((e) => e.tokenId === cert.tokenId && KIND_LABEL[e.kind]);

  return (
    <PortalPage wide>
      {back}
      <CertificatePreview cert={cert} meta={query.metadata} chainLabel={CONFIG.chainName} />
      <div className="mt-4 flex flex-wrap items-center gap-2 print:hidden">
        {canRevoke ? <RevokeButton tokenId={cert.tokenId} size="default" onDone={refresh} /> : null}
        {cert.revoked ? (
          <TxButton
            disabledReason={roles.isNftAdmin ? undefined : "Only the NFT contract owner can reinstate."}
            action={() => writeReinstateCertificate(cert.tokenId)}
            success="Certificate reinstated"
            onSuccess={refresh}
          >
            Reinstate certificate
          </TxButton>
        ) : null}
        <Button
          variant="outline"
          className="gap-2"
          onClick={async () => { if (await copyText(verifyUrl(tokenId))) toast.success("Link copied"); }}
        >
          <Copy className="size-4" />Copy verification link
        </Button>
      </div>
      <div className="mt-4"><QRCodeCard value={verifyUrl(tokenId)} label="Share verification" downloadName={`certificate-${tokenId}`} /></div>
      {history.length ? (
        <section className="mt-8 print:hidden">
          <h2 className="font-semibold">Activity</h2>
          <ol className="mt-3 divide-y divide-border border-y border-border text-sm">
            {history.map((e, i) => (
              <li key={`${e.kind}-${e.ts}-${i}`} className="flex justify-between gap-3 py-2">
                <span>{KIND_LABEL[e.kind]}</span>
                <span className="text-xs text-muted-foreground">{formatDateTime(e.ts)}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </PortalPage>
  );
}