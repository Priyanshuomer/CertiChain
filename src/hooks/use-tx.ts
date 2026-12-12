import { useCallback, useState } from "react";
import { toast } from "sonner";
import { decodeError } from "@/lib/errors";
import { explorerTxUrl } from "@/config/contracts";

interface RunTxOptions {
  /** must call the contract write; returns an ethers tx (or a demo tx) */
  action: () => Promise<unknown>;
  pending?: string;
  success?: string;
  onSuccess?: (receipt: Record<string, unknown> | null) => void | Promise<void>;
}

interface TxLike {
  hash?: string;
  wait?: () => Promise<unknown>;
}

/** Wallet transaction flow: confirm → pending → confirmed / failed. */
export function useTx() {
  const [busy, setBusy] = useState(false);

  const runTx = useCallback(
    async (opts: RunTxOptions): Promise<Record<string, unknown> | null> => {
      setBusy(true);
      try {
        const tx = (await opts.action()) as TxLike | null;
        const pendingId = toast.loading(opts.pending ?? "Confirm in wallet…", {
          description: tx?.hash && !tx.hash.startsWith("0xdemo") ? undefined : "Demo transaction",
        });
        const receipt = (tx?.wait ? await tx.wait() : tx) as Record<string, unknown> | null;
        toast.dismiss(pendingId);
        if (!receipt) throw new Error("No receipt");
        toast.success(opts.success ?? "Transaction confirmed", {
          description: tx?.hash && !tx.hash.startsWith("0xdemo") ? undefined : undefined,
          action: tx?.hash && !tx.hash.startsWith("0xdemo")
            ? { label: "View tx", onClick: () => window.open(explorerTxUrl(tx.hash!), "_blank") }
            : undefined,
        });
        await opts.onSuccess?.(receipt);
        return receipt;
      } catch (e) {
        const decoded = decodeError(e);
        toast.error(decoded.message, {
          description: decoded.details,
        });
        return null;
      } finally {
        setBusy(false);
      }
    },
    []
  );

  return { runTx, busy };
}
