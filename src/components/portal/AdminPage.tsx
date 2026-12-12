import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ethers } from "ethers";
import { Activity, ArrowLeft, BadgeCheck, Building2, ClipboardList, FileCheck2, ShieldX } from "lucide-react";
import { AddressChip } from "@/components/certi/AddressChip";
import { StatCard } from "@/components/certi/StatCard";
import { StatusBadge, type BadgeStatus } from "@/components/certi/StatusBadge";
import { TxButton } from "@/components/certi/TxButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMounted } from "@/hooks/use-mounted";
import { useRoles, type Roles } from "@/hooks/use-roles";
import { useWallet } from "@/hooks/use-wallet";
import { CONFIG, explorerTxUrl } from "@/config/contracts";
import {
  fetchAllOrgRecords, fetchCertificates, fetchEvents, fetchNftRegistry, fetchOrgCertificates,
  fetchOrgRecord, fetchOrgStatus, fetchOwners, fetchStats, isDemoMode,
  writeApproveOrg, writeBlockOrg, writeReinstateCertificate, writeSetRegistry, writeUpdateOrgWallet,
} from "@/lib/chain";
import { formatDate, formatRelative, shortAddress } from "@/lib/format";
import { orgDisplayName } from "@/lib/orgNames";
import { useOrgProfiles } from "@/lib/applications-client";
import { AccessDenied, ConnectPrompt, PortalPage, PortalSkeleton } from "./Guards";
import { CertificateDetail } from "./CertificateDetail";
import { RevokeButton } from "./RevokeButton";
import { PageTitle, QueryError } from "./shared";

const ORG_BADGE: BadgeStatus[] = ["unregistered", "pending", "approved", "blocked"];

const EVENT_LABEL: Record<string, string> = {
  OrgRegistered: "Organisation registered",
  OrgApproved: "Organisation approved",
  OrgBlocked: "Organisation blocked",
  OrgWalletUpdated: "Organisation wallet updated",
  CertificateMinted: "Certificate minted",
  CertificateRevoked: "Certificate revoked",
  CertificateReinstated: "Certificate reinstated",
};

export function AdminPage({ section = "home", wallet, tokenId }: { section?: string; wallet?: string; tokenId?: string }) {
  const { address } = useWallet();
  const roles = useRoles();
  if (!address) return <PortalPage><ConnectPrompt what="the admin portal" /></PortalPage>;
  if (roles.loading) return <PortalSkeleton />;
  if (roles.isError) return <PortalPage><QueryError onRetry={roles.refetch} message="Couldn't check your wallet's role." /></PortalPage>;
  if (!roles.isAdmin)
    return (
      <PortalPage>
        <AccessDenied title="Admin access required" reason="This wallet doesn't own the CertiChain registry or NFT contract." />
      </PortalPage>
    );
  if (tokenId) return <CertificateDetail tokenId={tokenId} role="admin" />;
  if (wallet) return <AdminOrgDetail wallet={wallet} roles={roles} />;
  if (section === "orgs") return <AdminOrgs roles={roles} />;
  if (section === "certificates") return <AdminCertificates roles={roles} />;
  if (section === "settings") return <AdminSettings roles={roles} />;
  return <AdminHome roles={roles} />;
}

function AdminHome({ roles }: { roles: Roles }) {
  const mounted = useMounted();
  const stats = useQuery({ queryKey: ["stats"], queryFn: fetchStats, staleTime: 20_000 });
  const orgs = useQuery({ queryKey: ["admin-orgs"], queryFn: fetchAllOrgRecords, staleTime: 20_000 });
  const events = useQuery({ queryKey: ["events"], queryFn: fetchEvents, staleTime: 20_000 });
  const count = (s: number) => (orgs.data ? orgs.data.filter((o) => o.status === s).length : "—");
  const showTx = mounted && !isDemoMode();

  return (
    <PortalPage wide>
      <PageTitle eyebrow="Administration" title="Control room" text="Registry oversight and certificate activity." />
      <div className="mb-5 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">This wallet owns:</span>
        {roles.isRegistryAdmin ? <Badge variant="secondary">Registry</Badge> : null}
        {roles.isNftAdmin ? <Badge variant="secondary">NFT contract</Badge> : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Organisations" value={stats.data?.totalOrgs ?? "—"} icon={<Building2 className="size-5" />} />
        <StatCard label="Awaiting approval" value={count(1)} icon={<Activity className="size-5" />} />
        <StatCard label="Approved" value={count(2)} icon={<BadgeCheck className="size-5" />} />
        <StatCard label="Blocked" value={count(3)} icon={<ShieldX className="size-5" />} />
        <StatCard label="Certificates" value={stats.data?.totalMinted ?? "—"} icon={<FileCheck2 className="size-5" />} />
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link to="/admin/applications"><Button className="gap-2"><ClipboardList className="size-4" />Applications</Button></Link>
        <Link to="/admin/orgs"><Button variant="outline">Manage organisations</Button></Link>
        <Link to="/admin/certificates"><Button variant="outline">Manage certificates</Button></Link>
        <Link to="/admin/settings"><Button variant="outline">Settings</Button></Link>
      </div>
      <section className="mt-8">
        <h2 className="font-semibold">Recent activity</h2>
        {events.isError ? (
          <QueryError onRetry={() => void events.refetch()} message="Couldn't load activity." />
        ) : (
          <div className="mt-3 divide-y divide-border border-y border-border">
            {(events.data ?? []).slice(0, 12).map((e, i) => (
              <div key={`${e.kind}-${e.ts}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span>
                  {EVENT_LABEL[e.kind] ?? e.kind}
                  <span className="text-muted-foreground">
                    {e.tokenId !== undefined ? ` · #${e.tokenId}` : e.wallet ? ` · ${shortAddress(e.wallet)}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-3 text-xs text-muted-foreground">
                  {formatRelative(e.ts)}
                  {showTx && e.txHash ? <a href={explorerTxUrl(e.txHash)} target="_blank" rel="noreferrer" className="underline">tx</a> : null}
                </span>
              </div>
            ))}
            {events.isSuccess && !events.data.length ? <p className="py-4 text-sm text-muted-foreground">No recent activity in the scanned block range.</p> : null}
          </div>
        )}
      </section>
    </PortalPage>
  );
}

/** Registered organisations only. New requests are handled under Applications. */
function AdminOrgs({ roles }: { roles: Roles }) {
  const qc = useQueryClient();
  const orgs = useQuery({ queryKey: ["admin-orgs"], queryFn: fetchAllOrgRecords, staleTime: 20_000 });
  const profiles = useOrgProfiles();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all");
  const canRegistry = roles.isRegistryAdmin;
  const invalidate = async () => { await qc.invalidateQueries(); };

  const nameOf = (o: { wallet: string; orgCode: string }) =>
    profiles.data?.get(o.wallet.toLowerCase())?.instituteName ?? orgDisplayName(o.wallet, o.orgCode);
  const registered = (orgs.data ?? []).filter((o) => o.status === 2 || o.status === 3);
  const waiting = (orgs.data ?? []).filter((o) => o.status === 1).length;
  const q = search.trim().toLowerCase();
  const shown = registered.filter(
    (o) =>
      (tab === "all" || o.status === Number(tab)) &&
      (!q || o.wallet.toLowerCase().includes(q) || o.orgCode.toLowerCase().includes(q) || nameOf(o).toLowerCase().includes(q))
  );

  return (
    <PortalPage wide>
      <PageTitle eyebrow="Administration" title="Manage organisations" text="Registered organisations. Block, re-approve or move them to a new wallet." />
      <Card className="mb-6">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <span className="text-muted-foreground">
            New organisations apply from the Organisation page. Review requests, approve or reject them under Applications.
            {waiting ? ` ${waiting} request${waiting === 1 ? " is" : "s are"} waiting.` : ""}
          </span>
          <Link to="/admin/applications"><Button size="sm" className="gap-2"><ClipboardList className="size-4" />Open applications</Button></Link>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <Input className="max-w-sm" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter by name, wallet or code" aria-label="Filter organisations" />
        {[["all", "All"], ["2", "Approved"], ["3", "Blocked"]].map(([v, l]) => (
          <Button key={v} size="sm" variant={tab === v ? "secondary" : "ghost"} onClick={() => setTab(v ?? "all")}>{l}</Button>
        ))}
      </div>
      {orgs.isError ? (
        <QueryError onRetry={() => void orgs.refetch()} />
      ) : (
        <div className="mt-4 divide-y divide-border border-y border-border">
          {shown.map((o) => (
            <div key={o.wallet} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <Link to="/admin/orgs/$wallet" params={{ wallet: o.wallet }} className="text-sm font-medium text-primary underline">{nameOf(o)}</Link>
                <p className="mt-1 font-mono text-xs text-muted-foreground">{shortAddress(o.wallet, 6)}</p>
              </div>
              <StatusBadge status={ORG_BADGE[o.status] ?? "unregistered"} />
              <OrgActions wallet={o.wallet} status={o.status} canRegistry={canRegistry} onDone={invalidate} />
            </div>
          ))}
          {orgs.isSuccess && !shown.length ? <p className="py-6 text-sm text-muted-foreground">No registered organisations match.</p> : null}
        </div>
      )}
    </PortalPage>
  );
}

export function OrgActions({ wallet, status, canRegistry, onDone }: { wallet: string; status: number; canRegistry: boolean; onDone: () => Promise<void> }) {
  const [reason, setReason] = useState("");
  if (!canRegistry) return <span className="text-xs text-muted-foreground">Registry owner access required</span>;
  if (status === 1) return <TxButton size="sm" action={() => writeApproveOrg(wallet)} success="Organisation approved" onSuccess={onDone}>Approve</TxButton>;
  if (status === 3) return <TxButton size="sm" action={() => writeApproveOrg(wallet)} success="Organisation re-approved" onSuccess={onDone}>Re-approve</TxButton>;
  if (status === 2)
    return (
      <div className="flex gap-2">
        <Input aria-label="Block reason" className="w-44" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required)" />
        <TxButton
          size="sm"
          variant="destructive"
          disabledReason={reason.trim() ? undefined : "Enter a reason first. It's recorded in the event log."}
          action={() => writeBlockOrg(wallet, reason.trim())}
          success="Organisation blocked"
          onSuccess={async () => { setReason(""); await onDone(); }}
        >
          Block
        </TxButton>
      </div>
    );
  return null;
}

function AdminOrgDetail({ wallet, roles }: { wallet: string; roles: Roles }) {
  const qc = useQueryClient();
  const record = useQuery({ queryKey: ["admin-org", wallet], queryFn: () => fetchOrgRecord(wallet) });
  const issued = useQuery({ queryKey: ["org-certificates", wallet], queryFn: () => fetchOrgCertificates(wallet), staleTime: 20_000 });
  const events = useQuery({ queryKey: ["events"], queryFn: fetchEvents, staleTime: 20_000 });
  const profiles = useOrgProfiles();
  const org = record.data;
  const profile = profiles.data?.get(wallet.toLowerCase());
  const w = wallet.toLowerCase();
  const history = (events.data ?? []).filter(
    (e) => e.kind.startsWith("Org") && (e.wallet?.toLowerCase() === w || e.by?.toLowerCase() === w || (!!org && e.orgCode === org.orgCode))
  );
  const invalidate = async () => { await qc.invalidateQueries(); };

  return (
    <PortalPage wide>
      <Link to="/admin/orgs"><Button variant="ghost" className="mb-5 gap-2"><ArrowLeft className="size-4" />Organisations</Button></Link>
      <PageTitle
        eyebrow="Organisation record"
        title={profile?.instituteName ?? (org ? orgDisplayName(org.wallet, org.orgCode) : shortAddress(wallet))}
        text={profile ? `${profile.instituteType} · ${profile.city}, ${profile.country}` : "Registry details and lifecycle controls."}
      />
      {record.isError ? <QueryError onRetry={() => void record.refetch()} /> : !org ? (
        <p className="text-sm text-muted-foreground">{record.isLoading ? "Loading record…" : "This wallet isn't registered."}</p>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <AddressChip address={org.wallet} size={6} />
                <StatusBadge status={ORG_BADGE[org.status] ?? "unregistered"} />
              </div>
              <p className="break-all font-mono text-xs">Org code: {org.orgCode}</p>
              <p className="text-sm text-muted-foreground">
                Registered {formatDate(org.registeredAt)} · Updated {formatDate(org.updatedAt)} · {issued.data?.length ?? "—"} certificate(s) issued
              </p>
              <OrgActions wallet={org.wallet} status={org.status} canRegistry={roles.isRegistryAdmin} onDone={invalidate} />
              <p className="border-t border-border pt-3 text-xs text-muted-foreground">
                The institute's submitted details and documents are under <Link to="/admin/applications" className="text-primary underline">Applications</Link>.
              </p>
            </CardContent>
          </Card>
          <UpdateWalletForm orgCode={org.orgCode} current={org.wallet} canRegistry={roles.isRegistryAdmin} onDone={invalidate} />
          <section>
            <h2 className="font-semibold">History</h2>
            <div className="mt-3 divide-y divide-border border-y border-border text-sm">
              {history.map((e, i) => (
                <div key={`${e.kind}-${e.ts}-${i}`} className="flex flex-wrap justify-between gap-2 py-3">
                  <span>{EVENT_LABEL[e.kind]}{e.reason ? <span className="text-muted-foreground"> · {e.reason}</span> : null}</span>
                  <span className="text-xs text-muted-foreground">{formatDate(e.ts)}</span>
                </div>
              ))}
              {events.isSuccess && !history.length ? <p className="py-4 text-muted-foreground">No events in the scanned range.</p> : null}
            </div>
          </section>
        </div>
      )}
    </PortalPage>
  );
}

function UpdateWalletForm({ orgCode, current, canRegistry, onDone }: { orgCode: string; current: string; canRegistry: boolean; onDone: () => Promise<void> }) {
  const navigate = useNavigate();
  const [next, setNext] = useState("");
  const n = next.trim();
  const reason = !canRegistry ? "This wallet doesn't own the registry contract."
    : !ethers.isAddress(n) ? "Enter a valid wallet address."
    : n.toLowerCase() === current.toLowerCase() ? "That's already the current wallet."
    : undefined;
  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Rotate wallet (key rotation)</h2>
        <p className="text-sm text-muted-foreground">The old wallet loses access immediately. The new wallet must not be registered yet.</p>
        <Input className="max-w-lg" value={next} onChange={(e) => setNext(e.target.value)} placeholder="New wallet address 0x…" aria-label="New wallet address" />
        <TxButton
          variant="destructive"
          disabledReason={reason}
          action={async () => {
            if ((await fetchOrgStatus(n)) !== 0) throw new Error("That wallet is already registered.");
            return writeUpdateOrgWallet(orgCode, n);
          }}
          success="Wallet updated"
          onSuccess={async () => {
            await onDone();
            void navigate({ to: "/admin/orgs/$wallet", params: { wallet: n } });
          }}
        >
          Update wallet
        </TxButton>
      </CardContent>
    </Card>
  );
}

const PAGE = 20;

function AdminCertificates({ roles }: { roles: Roles }) {
  const qc = useQueryClient();
  const stats = useQuery({ queryKey: ["stats"], queryFn: fetchStats, staleTime: 20_000 });
  const total = stats.data?.totalMinted ?? 0;
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState("");
  const stop = Math.max(0, total - offset);
  const from = Math.max(0, stop - PAGE);
  const ids = Array.from({ length: stop - from }, (_, i) => stop - 1 - i); // newest first
  const certs = useQuery({
    queryKey: ["certificates", ids.join(",")],
    queryFn: () => fetchCertificates(ids),
    enabled: ids.length > 0,
    staleTime: 20_000,
  });
  const refresh = () => qc.invalidateQueries();
  const q = query.trim().toLowerCase().replace(/^#/, "");
  const shown = (certs.data ?? []).filter((c) => !q || String(c.tokenId).includes(q) || c.student.toLowerCase().includes(q) || c.org.toLowerCase().includes(q));
  const noNft = roles.isNftAdmin ? undefined : "Only the NFT contract owner can do this.";

  return (
    <PortalPage wide>
      <PageTitle eyebrow="Administration" title="All certificates" text="Review issued credentials and apply NFT-owner status actions." />
      <div className="flex flex-wrap items-center gap-2">
        <Input className="max-w-sm" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter this page by ID, student or issuer" aria-label="Filter certificates" />
        {/^\d+$/.test(q) ? <Link to="/admin/certificates/$tokenId" params={{ tokenId: q }}><Button variant="outline">Open #{q}</Button></Link> : null}
        <Button variant="outline" onClick={() => void refresh()}>Refresh</Button>
      </div>
      {certs.isError || stats.isError ? (
        <QueryError onRetry={() => { void stats.refetch(); void certs.refetch(); }} />
      ) : (
        <div className="mt-5 divide-y divide-border border-y border-border">
          {shown.map((c) => (
            <div key={c.tokenId} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <Link to="/admin/certificates/$tokenId" params={{ tokenId: String(c.tokenId) }} className="font-mono text-sm text-primary underline">#{c.tokenId}</Link>
              <AddressChip address={c.student} showCopy={false} />
              <StatusBadge status={c.status} size="sm" />
              {c.revoked ? (
                <TxButton size="sm" disabledReason={noNft} action={() => writeReinstateCertificate(c.tokenId)} success="Certificate reinstated" onSuccess={refresh}>Reinstate</TxButton>
              ) : (
                <RevokeButton tokenId={c.tokenId} disabledReason={noNft} onDone={refresh} />
              )}
            </div>
          ))}
          {certs.isSuccess && !shown.length ? <p className="py-6 text-sm text-muted-foreground">No certificates on this page.</p> : null}
        </div>
      )}
      <div className="mt-4 flex items-center justify-between">
        <Button variant="outline" disabled={offset + PAGE >= total} onClick={() => setOffset((o) => o + PAGE)}>Older</Button>
        <span className="text-xs text-muted-foreground">{ids.length ? `IDs ${from} to ${stop - 1} of ${total}` : "No certificates yet"} · IDs start at 0</span>
        <Button variant="outline" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - PAGE))}>Newer</Button>
      </div>
    </PortalPage>
  );
}

function AdminSettings({ roles }: { roles: Roles }) {
  const qc = useQueryClient();
  const owners = useQuery({ queryKey: ["owners"], queryFn: fetchOwners, staleTime: 20_000 });
  const reg = useQuery({ queryKey: ["nft-registry"], queryFn: fetchNftRegistry, staleTime: 20_000 });
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const n = next.trim();
  const reason = !roles.isNftAdmin ? "This wallet doesn't own the NFT contract."
    : !ethers.isAddress(n) ? "Enter a valid registry address."
    : confirm !== "CHANGE REGISTRY" ? "Type CHANGE REGISTRY to confirm."
    : undefined;

  return (
    <PortalPage wide>
      <PageTitle eyebrow="Administration" title="Contract settings" text="Review the deployed contracts and update the NFT's registry reference." />
      <Card>
        <CardContent className="space-y-6 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><p className="text-xs text-muted-foreground">Registry (configured in this app)</p><AddressChip address={CONFIG.registryAddress} size={6} /></div>
            <div><p className="text-xs text-muted-foreground">Registry the NFT currently uses</p>{reg.data ? <AddressChip address={reg.data} size={6} /> : <span className="text-sm">{reg.isLoading ? "Loading…" : "Unavailable"}</span>}</div>
            <div><p className="text-xs text-muted-foreground">NFT contract</p><AddressChip address={CONFIG.nftAddress} size={6} /></div>
            <p className="text-sm">Network: {CONFIG.chainName}</p>
            <div><p className="text-xs text-muted-foreground">Registry owner</p>{owners.data?.registryOwner ? <AddressChip address={owners.data.registryOwner} size={6} /> : "—"}</div>
            <div><p className="text-xs text-muted-foreground">NFT owner</p>{owners.data?.nftOwner ? <AddressChip address={owners.data.nftOwner} size={6} /> : "—"}</div>
          </div>
          {reg.data && reg.data.toLowerCase() !== CONFIG.registryAddress.toLowerCase() && !isDemoMode() ? (
            <p className="rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-xs text-warning">
              The NFT uses a different registry than the one configured in this app. Organisation approvals here may not match who can mint.
            </p>
          ) : null}
          <div className="space-y-3 rounded-xl border border-danger/25 p-4">
            <p className="font-semibold text-danger">Danger zone · change registry</p>
            <p className="text-sm text-muted-foreground">This changes which contract decides who may mint. Use only a verified CertificateRegistry address.</p>
            <Input className="max-w-lg" value={next} onChange={(e) => setNext(e.target.value)} placeholder="New registry address" aria-label="New registry address" />
            <div>
              <Label htmlFor="confirm-registry">Type CHANGE REGISTRY to confirm</Label>
              <Input id="confirm-registry" className="mt-2 max-w-lg" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            <TxButton
              variant="destructive"
              disabledReason={reason}
              action={() => writeSetRegistry(n)}
              success="Registry updated"
              onSuccess={async () => { setNext(""); setConfirm(""); await qc.invalidateQueries(); }}
            >
              Change registry
            </TxButton>
          </div>
        </CardContent>
      </Card>
    </PortalPage>
  );
}