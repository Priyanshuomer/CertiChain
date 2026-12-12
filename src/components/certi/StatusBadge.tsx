import { CheckCircle2, XCircle, Clock, Hourglass, BadgeCheck, ShieldBan, Infinity as InfinityIcon, Ban } from "lucide-react";
import { cn } from "@/lib/utils";

export type BadgeStatus =
  | "valid"
  | "revoked"
  | "expired"
  | "pending"
  | "approved"
  | "blocked"
  | "no-expiry"
  | "unregistered"
  | "notfound";

const MAP: Record<BadgeStatus, { label: string; icon: typeof CheckCircle2; cls: string }> = {
  valid: { label: "Valid", icon: CheckCircle2, cls: "bg-success/10 text-success border-success/25" },
  revoked: { label: "Revoked", icon: Ban, cls: "bg-danger/10 text-danger border-danger/25" },
  expired: { label: "Expired", icon: Clock, cls: "bg-warning/10 text-warning border-warning/25" },
  pending: { label: "Pending", icon: Hourglass, cls: "bg-warning/10 text-warning border-warning/25" },
  approved: { label: "Approved", icon: BadgeCheck, cls: "bg-success/10 text-success border-success/25" },
  blocked: { label: "Blocked", icon: ShieldBan, cls: "bg-danger/10 text-danger border-danger/25" },
  "no-expiry": { label: "No expiry", icon: InfinityIcon, cls: "bg-muted text-muted-foreground border-border" },
  unregistered: { label: "Unregistered", icon: XCircle, cls: "bg-muted text-muted-foreground border-border" },
  notfound: { label: "Not found", icon: XCircle, cls: "bg-muted text-muted-foreground border-border" },
};

export function StatusBadge({
  status,
  className,
  size = "default",
}: {
  status: BadgeStatus;
  className?: string;
  size?: "default" | "sm";
}) {
  const { label, icon: Icon, cls } = MAP[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        cls,
        className
      )}
    >
      <Icon className={size === "sm" ? "size-3" : "size-3.5"} aria-hidden />
      {label}
    </span>
  );
}
