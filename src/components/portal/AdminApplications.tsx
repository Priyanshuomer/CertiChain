import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AddressChip, CopyButton } from "@/components/certi/AddressChip";
import { EmptyState } from "@/components/certi/EmptyState";
import { TxButton } from "@/components/certi/TxButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMounted } from "@/hooks/use-mounted";
import { useRoles } from "@/hooks/use-roles";
import { useWallet } from "@/hooks/use-wallet";
import { fetchOrgWalletsByStatus, isDemoMode, writeApproveOrg } from "@/lib/chain";
import { decodeError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import type { ApplicationRecord, ApplicationStatus } from "@/lib/applications";
import {
  clearSession,
  decideApplication,
  ensureSession,
  hasSession,
  loadAllApplications,
  registerAndApproveOnChain,
} from "@/lib/applications-client";
import { AccessDenied, ConnectPrompt, PortalPage, PortalSkeleton } from "./Guards";
import { PageTitle, QueryError } from "./shared";

const STYLE: Record<ApplicationStatus, string> = {
  pending: "bg-warning/10 text-warning border-warning/25",
  approved: "bg-success/10 text-success border-success/25",
  rejected: "bg-danger/10 text-danger border-danger/25",
};
const TABS = [["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"], ["all", "All"]] as const;
type Tab = (typeof TABS)[number][0];
const ts = (iso: string) => formatDateTime(Math.floor(new Date(iso).getTime() / 1000));

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-foreground">{children || "—"}</dd>
    </div>
  );
}

function ApplicationCard({
  app,
  canReview,
  onDecided,
}: {
  app: ApplicationRecord;
  canReview: boolean;
  onDecided: (id: string, status: ApplicationStatus, reason: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  const approve = async () => {
    if (busy) return;
    setBusy(true);
    const id = toast.loading("Preparing…");
    try {
      await decideApplication(app.id, "approved", "", () =>
        registerAndApproveOnChain(app.wallet, app.orgCode, (m) => toast.loading(m, { id }))
      );
      toast.success(`${app.instituteName} approved`, { id });
      onDecided(app.id, "approved", null);
    } catch (e) {
      toast.error(decodeError(e).message, { id });
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (busy) return;
    if (reason.trim().length < 5) return void toast.error("Give a reason (at least 5 characters).");
    setBusy(true);
    const id = toast.loading("Rejecting…");
    try {
      await decideApplication(app.id, "rejected", reason.trim());
      toast.success("Application rejected", { id });
      onDecided(app.id, "rejected", reason.trim());
      setRejecting(false);
      setReason("");
    } catch (e) {
      toast.error(decodeError(e).message, { id });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">{app.instituteName}</h2>
            <p className="text-sm text-muted-foreground">{app.instituteType} · {app.city}, {app.country}</p>
          </div>
          <span className={`rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${STYLE[app.status]}`}>{app.status}</span>
        </div>

        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Wallet"><AddressChip address={app.wallet} size={6} /></Detail>
          <Detail label="Org code (bytes32)">
            <span className="flex items-center gap-1 font-mono text-xs">{app.orgCode.slice(0, 10)}…{app.orgCode.slice(-6)}<CopyButton text={app.orgCode} label="Copy" /></span>
          </Detail>
          <Detail label="Registration no.">{app.registrationNumber}</Detail>
          <Detail label="Address">{[app.address, app.state].filter(Boolean).join(", ")}</Detail>
          <Detail label="Website">{app.website ? <a href={app.website} target="_blank" rel="noreferrer noopener" className="text-primary underline">{app.website}</a> : ""}</Detail>
          <Detail label="Contact">{app.contactName}</Detail>
          <Detail label="Email"><a href={`mailto:${app.contactEmail}`} className="text-primary underline">{app.contactEmail}</a></Detail>
          <Detail label="Phone">{app.contactPhone}</Detail>
          <Detail label="Submitted">{ts(app.createdAt)}{app.attempt > 1 ? ` (attempt ${app.attempt})` : ""}</Detail>
        </dl>
        {app.description ? <p className="text-sm text-muted-foreground">{app.description}</p> : null}

        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Documents</p>
          <ul className="mt-1 space-y-1 text-sm">
            {app.documents.map((d) => (
              <li key={d.path}>
                {d.url ? <a href={d.url} target="_blank" rel="noreferrer noopener" className="text-primary underline">{d.name}</a> : d.name}
                <span className="text-xs text-muted-foreground"> · {(d.size / 1024).toFixed(0)} KB</span>
              </li>
            ))}
          </ul>
        </div>

        {app.status === "rejected" ? <p className="rounded-lg border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">Rejected: {app.rejectionReason}</p> : null}
        {app.status !== "pending" && app.reviewedAt ? <p className="text-xs text-muted-foreground">Reviewed {ts(app.reviewedAt)}{app.txHash ? ` · tx ${app.txHash.slice(0, 10)}…` : ""}</p> : null}

        {app.status === "pending" ? (
          <div className="space-y-3 border-t border-border pt-4">
            {rejecting ? (
              <div className="space-y-2">
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason shown to the applicant (required)" aria-label="Rejection reason" />
                <div className="flex gap-2">
                  <Button variant="destructive" disabled={busy} onClick={() => void reject()}>{busy ? "Rejecting…" : "Confirm rejection"}</Button>
                  <Button variant="ghost" disabled={busy} onClick={() => setRejecting(false)}>Cancel</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button disabled={busy || !canReview} onClick={() => void approve()}>{busy ? "Working…" : "Approve and register on-chain"}</Button>
                <Button variant="outline" disabled={busy || !canReview} onClick={() => setRejecting(true)}>Reject</Button>
                {!canReview ? <span className="text-xs text-muted-foreground">Registry owner wallet required</span> : null}
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** A wallet registered on-chain as Pending that never filled in the application form. */
function ChainOnlyCard({ wallet, canReview, onDone }: { wallet: string; canReview: boolean; onDone: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="font-display text-base font-semibold text-foreground">On-chain request (no application details)</p>
          <div className="mt-1"><AddressChip address={wallet} size={6} /></div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-warning/25 bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">pending</span>
          <TxButton
            size="sm"
            disabledReason={canReview ? undefined : "Registry owner wallet required."}
            action={() => writeApproveOrg(wallet)}
            success="Organisation approved"
            onSuccess={onDone}
          >
            Approve
          </TxButton>
        </div>
      </CardContent>
    </Card>
  );
}

export function AdminApplications() {
  const { address } = useWallet();
  const roles = useRoles();
  const mounted = useMounted();
  const qc = useQueryClient();
  const demo = mounted && isDemoMode();
  const [ready, setReady] = useState(false);
  const [signing, setSigning] = useState(false);
  const [tab, setTab] = useState<Tab>("pending");
  const [q, setQ] = useState("");

  useEffect(() => {
    setReady(hasSession(address));
  }, [address]);

  const key = ["admin-applications", address?.toLowerCase()];
  const list = useQuery({
    queryKey: key,
    enabled: ready && !!address && roles.isAdmin && !demo,
    staleTime: 10_000,
    refetchInterval: 15_000, // new requests appear without clicking
    retry: false,
    queryFn: async () => {
      if (!hasSession(address)) {
        setReady(false); // session ended: back to the one-click sign-in, never a surprise popup
        return [] as ApplicationRecord[];
      }
      return loadAllApplications();
    },
  });
  const chainPending = useQuery({
    queryKey: ["chain-pending"],
    enabled: roles.isAdmin && !demo,
    staleTime: 10_000,
    refetchInterval: 15_000,
    queryFn: () => fetchOrgWalletsByStatus(1),
  });

  const signIn = async () => {
    setSigning(true);
    try {
      await ensureSession();
      setReady(true);
    } catch (e) {
      toast.error(decodeError(e).message);
    } finally {
      setSigning(false);
    }
  };

  const afterChange = () => {
    void qc.invalidateQueries({ queryKey: ["admin-orgs"] });
    void qc.invalidateQueries({ queryKey: ["stats"] });
    void qc.invalidateQueries({ queryKey: ["chain-pending"] });
    void qc.invalidateQueries({ queryKey: ["org-profiles"] });
    void qc.invalidateQueries({ queryKey: ["roles"] });
  };

  // Update the screen immediately, then confirm in the background.
  const onDecided = (id: string, status: ApplicationStatus, reason: string | null) => {
    qc.setQueryData<ApplicationRecord[]>(key, (old) =>
      old?.map((a) => (a.id === id ? { ...a, status, rejectionReason: reason, reviewedAt: new Date().toISOString() } : a))
    );
    afterChange();
    void list.refetch();
  };

  if (!address) return <PortalPage><ConnectPrompt what="the admin portal" /></PortalPage>;
  if (roles.loading) return <PortalSkeleton />;
  if (roles.isError) return <PortalPage><QueryError onRetry={roles.refetch} message="Couldn't check your wallet's role." /></PortalPage>;
  if (!roles.isAdmin)
    return <PortalPage><AccessDenied title="Admin access required" reason="This wallet doesn't own the CertiChain registry or NFT contract." /></PortalPage>;
  if (demo)
    return (
      <PortalPage>
        <EmptyState title="Applications need a live deployment" description="Demo mode has no backend. Set your contract addresses in .env and configure Supabase." />
      </PortalPage>
    );
  if (!ready)
    return (
      <PortalPage wide>
        <PageTitle eyebrow="Administration" title="Organisation applications" text="Review institute details and documents, then approve (registers the wallet on-chain) or reject with a reason." />
        <EmptyState
          title="Sign in once to load applications"
          description="Applications contain personal data. One signature (no gas) keeps you signed in on this device for 8 hours."
          action={<Button disabled={signing} onClick={() => void signIn()}>{signing ? "Waiting for wallet…" : "Sign in"}</Button>}
        />
      </PortalPage>
    );

  const all = list.data ?? [];
  const appWallets = new Set(all.map((a) => a.wallet.toLowerCase()));
  const chainOnly = (chainPending.data ?? []).filter((w) => !appWallets.has(w.toLowerCase()));
  const count = (s: ApplicationStatus) => all.filter((a) => a.status === s).length + (s === "pending" ? chainOnly.length : 0);
  const needle = q.trim().toLowerCase();
  const shown = all.filter(
    (a) =>
      (tab === "all" || a.status === tab) &&
      (!needle || a.instituteName.toLowerCase().includes(needle) || a.wallet.includes(needle) || a.contactEmail.toLowerCase().includes(needle))
  );
  const chainShown = tab === "pending" || tab === "all" ? chainOnly.filter((w) => !needle || w.toLowerCase().includes(needle)) : [];

  return (
    <PortalPage wide>
      <PageTitle eyebrow="Administration" title="Organisation applications" text="Review institute details and documents, then approve (registers the wallet on-chain) or reject with a reason." />
      <div className="flex flex-wrap items-center gap-2">
        {TABS.map(([v, l]) => (
          <Button key={v} size="sm" variant={tab === v ? "secondary" : "ghost"} onClick={() => setTab(v)}>
            {l} ({v === "all" ? all.length + chainOnly.length : count(v)})
          </Button>
        ))}
        <Input className="ml-auto max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, wallet or email" aria-label="Search applications" />
        <Button variant="outline" size="sm" disabled={list.isFetching} onClick={() => { void list.refetch(); void chainPending.refetch(); }}>
          {list.isFetching ? "Updating…" : "Refresh"}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => { clearSession(); setReady(false); }}>Sign out</Button>
      </div>

      {list.isError ? (
        <div className="mt-5"><QueryError onRetry={() => void list.refetch()} message={list.error instanceof Error ? list.error.message : "Couldn't load applications."} /></div>
      ) : (
        <div className="mt-5 space-y-4">
          {list.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
          {chainShown.map((w) => (
            <ChainOnlyCard key={w} wallet={w} canReview={roles.isRegistryAdmin} onDone={afterChange} />
          ))}
          {shown.map((a) => (
            <ApplicationCard key={a.id} app={a} canReview={roles.isRegistryAdmin} onDecided={onDecided} />
          ))}
          {list.isSuccess && !shown.length && !chainShown.length ? (
            <EmptyState title="Nothing here" description={tab === "pending" ? "No applications are waiting for review." : "No applications match this filter."} />
          ) : null}
          <p className="text-center text-xs text-muted-foreground">
            Approved organisations are managed under <Link to="/admin/orgs" className="text-primary underline">Manage organisations</Link>.
          </p>
        </div>
      )}
    </PortalPage>
  );
}