import { useState, type ReactNode } from "react";
import { BadgeCheck, Ban, Clock } from "lucide-react";
import { StatusBadge } from "./StatusBadge";
import { AddressChip } from "./AddressChip";
import { formatDate, expiryExplain, formatDateTime } from "@/lib/format";
import { metaImageHttp, metaTitle } from "@/lib/metadata";
import { usePublicOrgProfile } from "@/lib/applications-client";
import type { CertMetadata, CertificateInfo } from "@/lib/types";

/** Certificate-style on-chain + metadata result panel (shared by Verify, Student, Org detail). */
export function CertificatePreview({
  cert,
  meta,
  chainLabel,
}: {
  cert: CertificateInfo;
  meta: CertMetadata | null;
  chainLabel: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const profile = usePublicOrgProfile(cert.org).data ?? null;
  const image = metaImageHttp(meta);
  const title = metaTitle(meta, `Certificate #${cert.tokenId}`);
  const banner =
    cert.status === "valid"
      ? { icon: BadgeCheck, text: "VALID CERTIFICATE", cls: "bg-success/10 text-success border-success/25" }
      : cert.status === "revoked"
        ? { icon: Ban, text: "REVOKED", cls: "bg-danger/10 text-danger border-danger/25" }
        : { icon: Clock, text: "EXPIRED", cls: "bg-warning/10 text-warning border-warning/25" };
  const BannerIcon = banner.icon;
  const issued = cert.mintedAt ? formatDate(cert.mintedAt) : (meta?.issue_date ?? "—");
  const issuerBadge =
    cert.issuerStatus === 2 ? "approved" : cert.issuerStatus === 3 ? "blocked" : cert.issuerStatus === 1 ? "pending" : "unregistered";
  const issuerName = profile?.instituteName ?? meta?.issuer_name;

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card/80 shadow-sm">
      <div className={`flex items-center gap-3 border-b px-5 py-4 ${banner.cls}`}>
        <BannerIcon className="size-6 shrink-0" aria-hidden />
        <div>
          <p className="font-display text-lg font-bold tracking-tight">{banner.text}</p>
          <p className="text-xs opacity-80">
            Verified directly from the blockchain · {chainLabel}
          </p>
        </div>
      </div>

      <div className="grid gap-6 p-5 sm:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0 space-y-4">
          {image && !imgFailed ? (
            <div className="overflow-hidden rounded-xl border border-border bg-background">
              <img
                src={image}
                alt={title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="max-h-72 w-full object-contain"
              />
            </div>
          ) : null}
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
              {title}
            </h2>
            {meta?.description ? (
              <p className="mt-2 text-sm text-muted-foreground">{meta.description}</p>
            ) : null}
          </div>

          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Field label="Token ID" value={<span className="font-mono">#{cert.tokenId}</span>} />
            <Field label="Status" value={<StatusBadge status={cert.status} size="sm" />} />
            <Field label="Holder (student)" value={<AddressChip address={cert.student} />} />
            <Field
              label="Issuer (organisation)"
              value={
                profile ? (
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-medium">
                      {profile.instituteName}
                      <BadgeCheck className="size-4 shrink-0 text-success" aria-label="Verified by CertiChain" />
                    </p>
                    <AddressChip address={cert.org} />
                  </div>
                ) : (
                  <AddressChip address={cert.org} />
                )
              }
            />
            <Field label="Issuer status" value={<StatusBadge status={issuerBadge} size="sm" />} />
            <Field label="Issued" value={issued} />
            <Field label="Expiry" value={<span title={formatDateTime(cert.expiry)}>{expiryExplain(cert.expiry)}</span>} />
            <Field label="Metadata URI" value={<span className="min-w-0 truncate font-mono text-xs" title={cert.uri}>{cert.uri}</span>} />
          </dl>

          {cert.issuerStatus === 3 ? (
            <p className="rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-xs text-warning">
              The issuing organisation is currently blocked; the certificate itself remains on-chain and verifiable.
            </p>
          ) : null}

          {Array.isArray(meta?.attributes) && meta.attributes.length ? (
            <div className="flex flex-wrap gap-1.5">
              {meta.attributes.map((a, i) => (
                <span key={i} className="rounded-full border border-border bg-accent px-2.5 py-1 text-xs text-accent-foreground">
                  {a.trait_type}: <span className="font-medium">{a.value}</span>
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <aside className="space-y-3 text-sm">
          <div className="rounded-xl border border-border bg-background p-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Recipient</p>
            <p className="font-semibold text-foreground">{meta?.student_name ?? "—"}</p>
            {meta?.course ? <p className="mt-1 text-xs text-muted-foreground">{meta.course}</p> : null}
            {meta?.grade ? <p className="text-xs text-muted-foreground">Grade: {meta.grade}</p> : null}
            {issuerName ? (
              <div className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
                <p>Issued by {issuerName}</p>
                {profile ? (
                  <p className="mt-0.5">
                    {profile.instituteType} · {profile.city}, {profile.country}
                    {profile.website ? (
                      <>
                        {" · "}
                        <a href={profile.website} target="_blank" rel="noreferrer noopener" className="text-primary underline">
                          Website
                        </a>
                      </>
                    ) : null}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
          {meta ? null : (
            <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              Metadata unavailable — the on-chain result above is authoritative.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 flex items-center gap-2 text-foreground">{value}</dd>
    </div>
  );
}