import { Check, Copy, ExternalLink } from "lucide-react";
import { useState } from "react";
import { copyText, shortAddress } from "@/lib/format";
import { CONFIG, explorerAddressUrl } from "@/config/contracts";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { isDemoMode } from "@/lib/chain";
import { useMounted } from "@/hooks/use-mounted";

/** Deterministic pastel dot as a lightweight identicon. */
function AddressDot({ address }: { address: string }) {
  const h = [...address].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <span
      aria-hidden
      className="inline-block size-2.5 shrink-0 rounded-full"
      style={{ background: `linear-gradient(135deg, oklch(0.75 0.12 ${h}), oklch(0.65 0.14 ${(h + 40) % 360}))` }}
    />
  );
}

export function AddressChip({
  address,
  size = 4,
  showCopy = true,
  showExplorer = true,
  className,
  mono = true,
}: {
  address: string;
  size?: number;
  /** Set false inside links/cards: renders plain text instead of a copy button. */
  showCopy?: boolean;
  showExplorer?: boolean;
  className?: string;
  mono?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const mounted = useMounted();
  if (!address) return null;
  const short = shortAddress(address, size);
  const textCls = cn("truncate text-foreground/90", mono && "font-mono text-xs");

  return (
    <TooltipProvider delayDuration={200}>
      <span className={cn("inline-flex items-center gap-1 min-w-0", className)}>
        <AddressDot address={address} />
        {showCopy ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={async () => {
                  if (await copyText(address)) {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1200);
                  }
                }}
                className={cn(textCls, "hover:text-foreground transition-colors")}
                aria-label={`Copy address ${address}`}
              >
                {copied ? <Check className="size-3 text-success inline" /> : short}
              </button>
            </TooltipTrigger>
            <TooltipContent className="font-mono text-xs">{address}</TooltipContent>
          </Tooltip>
        ) : (
          <span className={textCls} title={address}>
            {short}
          </span>
        )}
        {showExplorer && mounted && !isDemoMode() && (
          <a
            href={explorerAddressUrl(address)}
            target="_blank"
            rel="noreferrer"
            aria-label="View on block explorer"
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <ExternalLink className="size-3" />
          </a>
        )}
      </span>
    </TooltipProvider>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        if (await copyText(text)) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }
      }}
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
    >
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      {copied ? "Copied" : label}
    </button>
  );
}

export const CHAIN_LABEL = () => CONFIG.chainName;