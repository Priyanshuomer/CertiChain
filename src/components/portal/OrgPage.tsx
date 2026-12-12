import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, FileCheck2, FileUp, LockKeyhole, Plus, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/certi/EmptyState";
import { StatCard } from "@/components/certi/StatCard";
import { StatusBadge } from "@/components/certi/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useRoles } from "@/hooks/use-roles";
import { useWallet } from "@/hooks/use-wallet";
import { fetchOrgCertificates } from "@/lib/chain";
import { ConnectPrompt, OrgStatusScreen, PortalPage, PortalSkeleton } from "./Guards";
import { CertificateDetail } from "./CertificateDetail";
import { MintPage } from "./MintPage";
import { RevokeButton } from "./RevokeButton";
import { SignaturePage } from "./SignaturePage";
import { CertificateGrid, PageTitle, QueryError, capitalize, useCertificateList } from "./shared";
import { consumeLastCapturedError } from "@/lib/error-capture";

export function OrgPage({ section = "home", tokenId }: { section?: string; tokenId?: string }) {
  const { address } = useWallet();
  const roles = useRoles();
  const queryClient = useQueryClient();
  const ids = useQuery({
    queryKey: ["org-certificates", address],
    enabled: !!address && roles.isApprovedOrg,
    queryFn: () => fetchOrgCertificates(address ?? ""),
    staleTime: 20_000,
  });

  if (!address) return <PortalPage><ConnectPrompt what="the organisation portal" /></PortalPage>;
  if (roles.loading) return <PortalSkeleton />;
  console.log(roles);
  if (roles.isError) return <PortalPage><QueryError onRetry={roles.refetch} message="Couldn't check your wallet's role." /></PortalPage>;
  
  if (!roles.isApprovedOrg)
    return (
      <PortalPage>
        <OrgStatusScreen status={roles.orgStatus} onRoleRefresh={() => void queryClient.invalidateQueries({ queryKey: ["roles"] })} />
      </PortalPage>
    );

  if (section === "mint") return <MintPage bulk={false} />;
  if (section === "bulk") return <MintPage bulk />;
  if (section === "signature") return <SignaturePage />;
  if (tokenId) return <CertificateDetail tokenId={tokenId} role="org" />;
  if (ids.isError) return <PortalPage><QueryError onRetry={() => void ids.refetch()} /></PortalPage>;
  if (section === "certificates") return <OrgCertificates ids={ids.data ?? []} loading={ids.isLoading} />;
  return <OrgDashboard ids={ids.data ?? []} loading={ids.isLoading} />;
}

const ACTIONS = [
  { to: "/org/mint" as const, label: "Issue one", icon: Plus },
  { to: "/org/bulk" as const, label: "Bulk issue", icon: FileUp },
  { to: "/org/signature" as const, label: "Signed voucher", icon: ShieldCheck },
  { to: "/org/certificates" as const, label: "Issued certificates", icon: FileCheck2 },
];

function OrgDashboard({ ids, loading }: { ids: number[]; loading: boolean }) {
  const list = useCertificateList(ids, 100);
  const hint = ids.length > 100 ? "latest 100" : undefined;
  return (
    <PortalPage wide>
      <PageTitle eyebrow="Organisation portal" title="Issuance dashboard" text="Issue soulbound credentials and manage certificates issued by this wallet." action={<StatusBadge status="approved" />} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Certificates issued" value={loading ? "—" : ids.length} icon={<FileCheck2 className="size-5" />} />
        <StatCard label="Valid" value={list.isLoading ? "—" : list.rows.filter((c) => c.status === "valid").length} icon={<BadgeCheck className="size-5" />} {...(hint ? { hint } : {})} />
        <StatCard label="Revoked" value={list.isLoading ? "—" : list.rows.filter((c) => c.revoked).length} icon={<LockKeyhole className="size-5" />} {...(hint ? { hint } : {})} />
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ACTIONS.map((a) => (
          <Link key={a.to} to={a.to}>
            <Card className="h-full transition-colors hover:border-primary/40">
              <CardContent className="flex items-center gap-3 p-5">
                <a.icon className="size-5 text-primary" />
                <span className="font-semibold">{a.label}</span>
                <ArrowRight className="ml-auto size-4 text-muted-foreground" />
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </PortalPage>
  );
}

function OrgCertificates({ ids, loading }: { ids: number[]; loading: boolean }) {
  const qc = useQueryClient();
  const list = useCertificateList(ids, 24);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const q = search.trim().toLowerCase().replace(/^#/, "");
  const match = (c: { tokenId: number; student: string; status: string }) =>
    (filter === "all" || c.status === filter) && (!q || String(c.tokenId).includes(q) || c.student.toLowerCase().includes(q));

  return (
    <PortalPage wide>
      <PageTitle eyebrow="Organisation portal" title="Issued certificates" text="Search, review, and revoke certificates issued by this wallet." action={<Link to="/org"><Button variant="outline">Dashboard</Button></Link>} />
      <div className="flex flex-wrap items-center gap-2">
        <Input className="max-w-sm" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search token ID or student wallet" aria-label="Search certificates" />
        {["all", "valid", "expired", "revoked"].map((v) => (
          <Button key={v} size="sm" variant={filter === v ? "secondary" : "ghost"} onClick={() => setFilter(v)}>{capitalize(v)}</Button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Searches the certificates loaded below. Use "Load more" to include older ones.</p>
      {loading ? (
        <div className="mt-6 text-sm text-muted-foreground">Loading issued certificates…</div>
      ) : (
        <CertificateGrid
          list={list}
          to="/org/certificates/$tokenId"
          filter={match}
          empty={<EmptyState className="mt-6" title="No issued certificates" description="Certificates issued by this organisation will appear here." />}
          renderActions={(c) =>
            c.revoked ? null : (
              <div className="mt-2"><RevokeButton tokenId={c.tokenId} onDone={() => qc.invalidateQueries()} /></div>
            )
          }
        />
      )}
    </PortalPage>
  );
}