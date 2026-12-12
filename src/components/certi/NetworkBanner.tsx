import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useWallet } from "@/hooks/use-wallet";
import { Button } from "@/components/ui/button";
import { CONFIG } from "@/config/contracts";
import { decodeError } from "@/lib/errors";

export function NetworkBanner() {
  const { wrongNetwork, switchNetwork, isDemo } = useWallet();
  if (isDemo || !wrongNetwork) return null;

  const onSwitch = async () => {
    try {
      await switchNetwork();
    } catch (e) {
      toast.error(decodeError(e).message);
    }
  };

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-center gap-3 bg-danger/15 px-4 py-2.5 text-sm text-danger"
    >
      <AlertTriangle className="size-4" aria-hidden />
      <span>
        Your wallet is on the wrong network. CertiChain runs on {CONFIG.chainName}.
      </span>
      <Button size="sm" variant="outline" onClick={onSwitch} className="border-danger/40 text-danger hover:bg-danger/10 hover:text-danger">
        Switch network
      </Button>
    </div>
  );
}