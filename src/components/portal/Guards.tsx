import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Clock, Hourglass, Lock, ShieldX, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CopyButton } from "@/components/certi/AddressChip";
import { Skeleton } from "@/components/ui/skeleton";
import { useWallet } from "@/hooks/use-wallet";
import { decodeError } from "@/lib/errors";
import { shortAddress } from "@/lib/format";
import { ApplyForm } from "./ApplyForm";

/** Prompt to connect a wallet before entering a portal. */
export function ConnectPrompt({ what = "this portal" }: { what?: string }) {
  const { connect, installed, isConnecting, isDemo } = useWallet();
  const onConnect = async () => {
    try {
      await connect();
    } catch (e) {
      toast.error(decodeError(e).message);
    }
  };
  return (
    <Card className="mx-auto w-full max-w-lg shadow-elegant">
      <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
        <div className="rounded-2xl bg-primary/10 p-4 text-primary">
          <Wallet className="size-8" aria-hidden />
        </div>
        <h1 className="font-display text-xl font-bold text-foreground">Connect your wallet</h1>
        <p className="text-sm text-muted-foreground">
          {installed || isDemo
            ? `You need to connect a wallet to open ${what}.`
            : `No wallet detected. Install a wallet (MetaMask, Rabby…) to open ${what}. You can still verify certificates without one.`}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {installed || isDemo ? (
            <Button onClick={() => void onConnect()} disabled={isConnecting} className="bg-gradient-primary text-primary-foreground hover:opacity-90">
              {isConnecting ? "Connecting…" : "Connect wallet"}
            </Button>
          ) : (
            <a href="https://metamask.io/download/" target="_blank" rel="noreferrer">
              <Button className="bg-gradient-primary text-primary-foreground hover:opacity-90">Install MetaMask</Button>
            </a>
          )}
          <Link to="/verify">
            <Button variant="outline">Verify without a wallet</Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

/** Friendly access-denied screen with explanation and a way out. */
export function AccessDenied({ title, reason }: { title: string; reason: string }) {
  return (
    <Card className="mx-auto w-full max-w-lg border-danger/25 shadow-elegant">
      <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
        <div className="rounded-2xl bg-danger/10 p-4 text-danger">
          <Lock className="size-8" aria-hidden />
        </div>
        <h1 className="font-display text-xl font-bold text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground">{reason}</p>
        <Link to="/verify">
          <Button variant="outline">Go to Verify</Button>
        </Link>
      </CardContent>
    </Card>
  );
}

function TimelineStep({
  label,
  state,
  icon: Icon,
  last,
}: {
  label: string;
  state: "done" | "current" | "todo";
  icon: typeof CheckCircle2;
  last?: boolean;
}) {
  const tone =
    state === "done" ? "text-success bg-success/10" : state === "current" ? "text-warning bg-warning/10" : "text-muted-foreground bg-muted";
  return (
    <div className="flex flex-col items-center gap-2">
      <span className={`flex size-10 items-center justify-center rounded-full ${tone}`}>
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="text-xs font-medium text-foreground">{label}</span>
      {!last ? <span className="h-5 w-px bg-border" /> : null}
    </div>
  );
}

/** Screens shown to wallets whose org status is not yet Approved. */
export function OrgStatusScreen({
  status,
  onRoleRefresh,
}: {
  status: 0 | 1 | 2 | 3;
  onRoleRefresh: () => void;
}) {
  const { address } = useWallet();
  if (status === 1) {
    return (
      <Card className="mx-auto w-full max-w-xl shadow-elegant">
        <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
          <div className="rounded-2xl bg-warning/10 p-4 text-warning">
            <Hourglass className="size-8" aria-hidden />
          </div>
          <h1 className="font-display text-xl font-bold text-foreground">Awaiting admin approval</h1>
          <p className="text-sm text-muted-foreground">
            Your organisation is registered and under review. Once the CertiChain admin approves your wallet, minting unlocks here.
          </p>
          <div className="flex items-start gap-1 py-2">
            <TimelineStep label="Registered" state="done" icon={CheckCircle2} />
            <TimelineStep label="Under review" state="current" icon={Clock} />
            <TimelineStep label="Approved" state="todo" icon={CheckCircle2} last />
          </div>
          <Button variant="outline" onClick={onRoleRefresh}>Check status again</Button>
        </CardContent>
      </Card>
    );
  }
  if (status === 3) {
    return (
      <Card className="mx-auto w-full max-w-xl border-danger/25 shadow-elegant">
        <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
          <div className="rounded-2xl bg-danger/10 p-4 text-danger">
            <ShieldX className="size-8" aria-hidden />
          </div>
          <h1 className="font-display text-xl font-bold text-foreground">Your organisation is suspended</h1>
          <p className="text-sm text-muted-foreground">
            An admin blocked this wallet, so no new certificates can be issued. Certificates already issued remain on-chain and verifiable.
          </p>
          {address ? <CopyButton text={address} label={`Copy ${shortAddress(address)}`} /> : null}
          <Button variant="outline" onClick={onRoleRefresh}>Check status again</Button>
        </CardContent>
      </Card>
    );
  }
  // Not registered: show the application flow
  return <ApplyForm onRefresh={onRoleRefresh} />;
}

/** Full-page portal wrapper: centers guard screens and page content. */
export function PortalPage({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto w-full px-4 py-8 sm:px-6 ${wide ? "max-w-7xl" : "max-w-5xl"}`}>
      {children}
    </div>
  );
}

export function PortalSkeleton() {
  return (
    <PortalPage wide>
      <Skeleton className="h-8 w-64" />
      <div className="mt-6 grid gap-4 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="mt-6 h-64 rounded-2xl" />
    </PortalPage>
  );
}