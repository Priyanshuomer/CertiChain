import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { useWallet } from "@/hooks/use-wallet";
import { useMounted } from "@/hooks/use-mounted";
import { DEMO_ACCOUNTS } from "@/lib/demo";
import { shortAddress, copyText } from "@/lib/format";
import { decodeError } from "@/lib/errors";
import { explorerAddressUrl, CONFIG } from "@/config/contracts";
import { isDemoMode } from "@/lib/chain";
import { Wallet, ChevronDown, Copy, ExternalLink, LogOut, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

function AvatarDot({ address }: { address: string }) {
  const h = [...address].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <span
      aria-hidden
      className="inline-block size-6 shrink-0 rounded-full ring-2 ring-background"
      style={{ background: `linear-gradient(135deg, oklch(0.7 0.14 ${h}), oklch(0.6 0.16 ${(h + 50) % 360}))` }}
    />
  );
}

export function ConnectWalletButton() {
  const { address, connect, disconnect, isConnecting, demoAccount, setDemoAccount, wrongNetwork } = useWallet();
  const mounted = useMounted();
  // isDemoMode() reads localStorage, so only trust it after hydration
  const demo = mounted && isDemoMode();

  const onConnect = async () => {
    try {
      await connect();
    } catch (e) {
      toast.error(decodeError(e).message);
    }
  };

  const onCopy = async (value: string) => {
    if (await copyText(value)) toast.success("Address copied");
    else toast.error("Couldn't copy the address");
  };

  if (address) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className={cn("gap-2", wrongNetwork && "border-danger/50 text-danger")}>
            <AvatarDot address={address} />
            <span className="font-mono text-xs">{shortAddress(address)}</span>
            {wrongNetwork ? <span className="hidden text-xs sm:inline">Wrong network</span> : null}
            <ChevronDown className="size-3.5 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="break-all font-mono text-xs">{address}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {demo && (
            <>
              <DropdownMenuLabel className="text-xs text-muted-foreground">Switch demo wallet</DropdownMenuLabel>
              {DEMO_ACCOUNTS.map((a) => (
                <DropdownMenuItem
                  key={a.address}
                  onClick={() => setDemoAccount(a.address)}
                  className={cn("gap-2 text-xs", demoAccount === a.address && "bg-accent")}
                >
                  {demoAccount === a.address ? <CheckCircle2 className="size-3.5 text-success" /> : <span className="size-3.5" />}
                  <span className="font-mono">{shortAddress(a.address, 3)}</span>
                  <span className="truncate text-muted-foreground">{a.label.split(" · ")[0]}</span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem className="gap-2" onClick={() => void onCopy(address)}>
            <Copy className="size-3.5" /> Copy address
          </DropdownMenuItem>
          {!demo && (
            <DropdownMenuItem
              className="gap-2"
              onClick={() => window.open(explorerAddressUrl(address), "_blank", "noopener,noreferrer")}
            >
              <ExternalLink className="size-3.5" /> View on {CONFIG.chainName} explorer
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="gap-2" onClick={() => void disconnect()}>
            <LogOut className="size-3.5" /> {demo ? "Disconnect (demo)" : "Disconnect"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <Button
      onClick={() => void onConnect()}
      disabled={isConnecting}
      className="gap-2 bg-gradient-primary text-primary-foreground shadow-elegant hover:opacity-90"
    >
      <Wallet className="size-4" />
      {isConnecting ? "Connecting…" : demo ? "Enter demo mode" : "Connect Wallet"}
    </Button>
  );
}