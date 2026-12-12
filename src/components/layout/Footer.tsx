import { Link } from "@tanstack/react-router";
import { Award, BookOpen, Github } from "lucide-react";
import { AddressChip } from "@/components/certi/AddressChip";
import { useMounted } from "@/hooks/use-mounted";
import { CONFIG, contractsConfigured } from "@/config/contracts";
import { setDemoModePref, isDemoMode } from "@/lib/chain";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const DOCS_URL = import.meta.env["VITE_DOCS_URL"] as string | undefined;
const GITHUB_URL = import.meta.env["VITE_GITHUB_URL"] as string | undefined;

export function Footer() {
  const mounted = useMounted();
  const configured = contractsConfigured();
  const demo = mounted && isDemoMode();
  // The demo switch only makes sense in development with real contracts set.
  // On a live site it would let visitors see fake "valid" certificates.
  const canToggleDemo = mounted && configured && import.meta.env.DEV;

  return (
    <footer className="mt-16 border-t border-border/60 bg-card/40 print:hidden">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-3 sm:px-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-gradient-primary text-primary-foreground">
              <Award className="size-4" aria-hidden />
            </span>
            <span className="font-display font-bold">CertiChain</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Soulbound certificates on-chain. Non-transferable, tamper-proof, instantly verifiable.
          </p>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Contracts</p>
          <div className="mt-2 space-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">Registry</span>
              {configured ? (
                <AddressChip address={CONFIG.registryAddress} size={3} />
              ) : (
                <span className="font-mono text-muted-foreground">not configured</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">NFT</span>
              {configured ? (
                <AddressChip address={CONFIG.nftAddress} size={3} />
              ) : (
                <span className="font-mono text-muted-foreground">not configured</span>
              )}
            </div>
            <p className="text-muted-foreground">Network: {CONFIG.chainName}</p>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Resources</p>
          <div className="flex flex-wrap gap-3 text-muted-foreground">
            <Link to="/verify" className="text-xs hover:text-foreground">Verify</Link>
            {DOCS_URL ? (
              <a href={DOCS_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs hover:text-foreground">
                <BookOpen className="size-3.5" /> Docs
              </a>
            ) : null}
            {GITHUB_URL ? (
              <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs hover:text-foreground">
                <Github className="size-3.5" /> GitHub
              </a>
            ) : null}
          </div>

          {canToggleDemo ? (
            <div className="flex items-center gap-2">
              <Switch
                id="demo-toggle"
                checked={demo}
                onCheckedChange={(on) => {
                  setDemoModePref(on);
                  toast.success(on ? "Demo mode enabled. Reloading…" : "Live chain mode. Reloading…");
                  setTimeout(() => window.location.reload(), 600);
                }}
              />
              <Label htmlFor="demo-toggle" className="text-xs text-muted-foreground">
                Demo mode {demo ? "(on)" : "(off)"} · dev only
              </Label>
            </div>
          ) : null}
          {mounted && !configured ? (
            <p className="text-[11px] text-muted-foreground">
              Demo mode with mock data. Set VITE_REGISTRY_ADDRESS and VITE_NFT_ADDRESS in .env to go live.
            </p>
          ) : null}
        </div>
      </div>
      <div className="border-t border-border/60 py-3 text-center text-[11px] text-muted-foreground">
        © {new Date().getFullYear()} CertiChain · Certificates are soulbound and cannot be transferred or sold
      </div>
    </footer>
  );
}