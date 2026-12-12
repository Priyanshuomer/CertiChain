import { useId, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CertificateCard, CertificateCardSkeleton } from "@/components/certi/CertificateCard";
import { EmptyState } from "@/components/certi/EmptyState";
import { useWallet } from "@/hooks/use-wallet";
import { fetchCertificate, fetchCertificates, fetchOrgCode } from "@/lib/chain";
import { uploadMetadata } from "@/lib/ipfs";
import { fetchMetadata } from "@/lib/metadata";
import { getOrgLabel } from "@/lib/orgNames";
import type { CertMetadata, CertificateInfo } from "@/lib/types";

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type TxLike = { hash?: string; wait?: () => Promise<unknown> };

export function PageTitle({ eyebrow, title, text, action }: { eyebrow: string; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
      <div>
        <p className="text-xs font-semibold uppercase text-primary">{eyebrow}</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-foreground">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{text}</p>
      </div>
      {action}
    </div>
  );
}

export function Field({
  label, value, setValue, placeholder, required, type = "text",
}: {
  label: string; value: string; setValue: (v: string) => void; placeholder?: string; required?: boolean; type?: string;
}) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type={type} required={!!required} className="mt-2" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder ?? ""} />
    </div>
  );
}

export function QueryError({ onRetry, message = "Couldn't read from the blockchain." }: { onRetry: () => void; message?: string }) {
  return (
    <EmptyState
      title={message}
      description="This is usually a temporary network problem."
      action={<Button variant="outline" onClick={onRetry}>Try again</Button>}
    />
  );
}

/** One certificate + its metadata (kept in cache, shared with the detail pages). */
export function useCertificate(tokenId: number | null) {
  const query = useQuery({
    queryKey: ["certificate", tokenId],
    enabled: tokenId !== null,
    queryFn: () => fetchCertificate(tokenId as number),
    staleTime: 20_000,
  });
  const meta = useQuery({
    queryKey: ["metadata", query.data?.uri],
    enabled: !!query.data?.uri,
    queryFn: () => fetchMetadata(query.data?.uri ?? ""),
    staleTime: 300_000,
  });
  return { ...query, metadata: meta.data ?? null };
}

/** Loads certificates a page at a time so a wallet with thousands of tokens doesn't fire thousands of RPC calls. */
export function useCertificateList(allIds: number[], pageSize = 12) {
  const [visible, setVisible] = useState(pageSize);
  const ids = allIds.slice(0, visible);
  const q = useQuery({
    queryKey: ["certificates", ids.join(",")],
    queryFn: () => fetchCertificates(ids),
    enabled: ids.length > 0,
    staleTime: 20_000,
    placeholderData: (prev) => prev,
  });
  return {
    rows: q.data ?? [],
    total: allIds.length,
    hasMore: allIds.length > visible,
    loadMore: () => setVisible((v) => v + pageSize),
    isLoading: q.isLoading,
    isError: q.isError,
    refetch: q.refetch,
  };
}
export type CertificateListState = ReturnType<typeof useCertificateList>;

type CardTarget = "/student/$tokenId" | "/org/certificates/$tokenId" | "/verify/$tokenId";

function MetaCard({ cert, to, actions }: { cert: CertificateInfo; to: CardTarget; actions?: ReactNode }) {
  const meta = useQuery({
    queryKey: ["metadata", cert.uri],
    queryFn: () => fetchMetadata(cert.uri),
    staleTime: 300_000,
  });
  return (
    <div>
      <CertificateCard cert={cert} meta={meta.data ?? null} to={to} />
      {actions}
    </div>
  );
}

export function CertificateGrid({
  list, to, empty, filter, renderActions,
}: {
  list: CertificateListState;
  to: CardTarget;
  empty: ReactNode;
  filter?: (c: CertificateInfo) => boolean;
  renderActions?: (c: CertificateInfo) => ReactNode;
}) {
  if (list.isError) return <QueryError onRetry={() => void list.refetch()} />;
  if (list.isLoading)
    return (
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => <CertificateCardSkeleton key={i} />)}
      </div>
    );
  if (list.total === 0) return <>{empty}</>;
  const rows = filter ? list.rows.filter(filter) : list.rows;
  return (
    <>
      {rows.length ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((c) => (
            <MetaCard key={c.tokenId} cert={c} to={to} actions={renderActions?.(c)} />
          ))}
        </div>
      ) : (
        <EmptyState className="mt-5" title="No certificates match" description="Try a different filter, or load more." />
      )}
      {list.hasMore ? (
        <div className="mt-6 flex justify-center">
          <Button variant="outline" onClick={list.loadMore}>Load more</Button>
        </div>
      ) : null}
    </>
  );
}

function toBase64(s: string): string {
  let bin = "";
  new TextEncoder().encode(s).forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}

/** Uploads metadata to IPFS; without a Pinata key falls back to an on-chain data URI (more gas). */
export async function resolveMetadataUri(meta: CertMetadata): Promise<string> {
  try {
    return await uploadMetadata(meta);
  } catch (error) {
    if (error instanceof Error && error.message.includes("not configured")) {
      toast.warning("IPFS isn't configured. Storing metadata on-chain as a data URI, which costs more gas.", { id: "ipfs-fallback" });
      return `data:application/json;base64,${toBase64(JSON.stringify(meta))}`;
    }
    throw error;
  }
}

/** Display name of the connected org (from the local label map), or "". */
export function useIssuerName(): string {
  const { address } = useWallet();
  const code = useQuery({
    queryKey: ["org-code", address],
    enabled: !!address,
    queryFn: () => fetchOrgCode(address ?? ""),
    staleTime: 60_000,
  });
  return getOrgLabel(code.data)?.name ?? "";
}