import { useState } from "react";
import { motion } from "framer-motion";
import { Lock } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "./StatusBadge";
import { AddressChip } from "./AddressChip";
import { formatDate, expiryExplain } from "@/lib/format";
import { metaImageHttp, metaTitle } from "@/lib/metadata";
import type { CertMetadata, CertificateInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CertificateCard({
  cert,
  meta,
  to,
  className,
}: {
  cert: CertificateInfo;
  meta: CertMetadata | null;
  /** TanStack route link target for the card */
  to: "/student/$tokenId" | "/org/certificates/$tokenId" | "/verify/$tokenId";
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const image = metaImageHttp(meta);
  const title = metaTitle(meta, `Certificate #${cert.tokenId}`);
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      <Link to={to} params={{ tokenId: String(cert.tokenId) }} className="block group">
        <Card className={cn("overflow-hidden border-border/70 bg-card/80 shadow-sm transition-all group-hover:shadow-md group-hover:border-primary/30", className)}>
          <div className="relative flex h-36 items-center justify-center overflow-hidden bg-gradient-to-br from-primary/15 via-accent to-primary/5">
            {image && !imgFailed ? (
              <img
                src={image}
                alt={title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="px-6 text-center font-display text-lg font-semibold text-foreground/85 line-clamp-2">
                {title}
              </span>
            )}
            <span className="absolute right-2 top-2">
              <StatusBadge status={cert.status} size="sm" />
            </span>
          </div>
          <div className="space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-foreground">{title}</p>
              <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="Soulbound, non-transferable" />
            </div>
            <p className="font-mono text-[11px] text-muted-foreground">#{cert.tokenId}</p>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <span>Issuer</span>
              <AddressChip address={cert.org} showCopy={false} showExplorer={false} size={3} />
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Issued {formatDate(cert.mintedAt)}</span>
              <span>{cert.revoked ? "—" : expiryExplain(cert.expiry)}</span>
            </div>
          </div>
        </Card>
      </Link>
    </motion.div>
  );
}

export function CertificateCardSkeleton() {
  return (
    <Card className="overflow-hidden">
      <Skeleton className="h-36 rounded-none" />
      <div className="space-y-2 p-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    </Card>
  );
}