import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { decodeError } from "@/lib/errors";
import { toast } from "sonner";
import { explorerTxUrl } from "@/config/contracts";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface TxButtonProps extends Omit<ButtonProps, "onClick" | "asChild" | "children"> {
  /** contract write to run; the button handles pending + error toasts itself */
  action: () => Promise<unknown>;
  pending?: string | undefined;
  success?: string | undefined;
  onSuccess?: ((receipt: Record<string, unknown> | null) => void | Promise<void>) | undefined;
  /** when set, the button is disabled with this explanation */
  disabledReason?: string | undefined;
  children: ReactNode;
}

export function TxButton({
  action,
  pending,
  success,
  onSuccess,
  disabledReason,
  children,
  disabled,
  ...rest
}: TxButtonProps) {
  const [busy, setBusy] = useState(false);
  const isDisabled = !!disabled || busy || !!disabledReason;

  const run = async () => {
    if (busy) return;
    setBusy(true);
    const toastId = toast.loading("Confirm in your wallet…");
    try {
      const tx = (await action()) as { hash?: string; wait?: () => Promise<unknown> } | null;
      toast.loading(pending ?? "Transaction pending…", { id: toastId });
      const receipt = (tx?.wait ? await tx.wait() : tx) as Record<string, unknown> | null;

      const hash = tx?.hash;
      const isDemoTx = !hash || hash.startsWith("0xdemo");
      toast.success(success ?? "Transaction confirmed", {
        id: toastId,
        ...(!isDemoTx && hash
          ? { action: { label: "View tx", onClick: () => window.open(explorerTxUrl(hash), "_blank") } }
          : {}),
      });

      try {
        await onSuccess?.(receipt);
      } catch (e) {
        console.error("onSuccess handler failed", e);
        toast.warning("Confirmed on-chain, but the screen couldn't refresh. Reload to see the latest state.");
      }
    } catch (e) {
      const decoded = decodeError(e);
      toast.error(decoded.message, {
        id: toastId,
        ...(decoded.details ? { description: decoded.details.slice(0, 160) } : {}),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={isDisabled ? 0 : undefined} className="inline-flex">
            <Button disabled={isDisabled} onClick={() => void run()} {...rest}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {children}
            </Button>
          </span>
        </TooltipTrigger>
        {isDisabled && disabledReason ? <TooltipContent>{disabledReason}</TooltipContent> : null}
      </Tooltip>
    </TooltipProvider>
  );
}