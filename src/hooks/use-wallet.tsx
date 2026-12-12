/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { CONFIG } from "@/config/contracts";
import { DEMO_ACCOUNTS, demoSession } from "@/lib/demo";
import { isDemoMode } from "@/lib/chain";
import { getActiveWalletProvider, setActiveWalletProvider, type WalletProviderLike } from "@/lib/wallet-provider";

interface EthereumProvider {
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener: (event: string, handler: (...args: unknown[]) => void) => void;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

const FLAG = "certichain-connected";
const hasReown = () => Boolean(import.meta.env["VITE_REOWN_PROJECT_ID"] as string | undefined);

function getInjected(): EthereumProvider | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { ethereum?: EthereumProvider }).ethereum;
}

function setFlag(on: boolean) {
  try {
    if (on) localStorage.setItem(FLAG, "1");
    else localStorage.removeItem(FLAG);
  } catch {
    /* storage blocked */
  }
}

function getFlag(): boolean {
  try {
    return localStorage.getItem(FLAG) === "1";
  } catch {
    return false;
  }
}

interface WalletContextValue {
  address: string | null;
  chainId: number | null;
  isDemo: boolean;
  installed: boolean;
  isConnecting: boolean;
  wrongNetwork: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  switchNetwork: () => Promise<void>;
  demoAccount: string | null;
  setDemoAccount: (a: string) => void;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [isDemo, setIsDemo] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [demoAccount, setDemoAccountState] = useState<string | null>(null);
  const [installed, setInstalled] = useState(false);

  const applyWallet = useCallback(
    (provider: WalletProviderLike | null, nextAddress: string | null, nextChainId: number | null) => {
      setActiveWalletProvider(provider);
      setAddress(nextAddress);
      setChainId(nextChainId);
      setFlag(!!nextAddress);
    },
    []
  );

  const startDemo = useCallback(() => {
    const defaultAccount = DEMO_ACCOUNTS[4]?.address;
    if (!defaultAccount) return;
    const acct = demoSession.account ?? defaultAccount;
    demoSession.account = acct;
    setDemoAccountState(acct);
    setAddress(acct);
    setChainId(CONFIG.chainId);
  }, []);

  // Detect mode and restore a previous real connection after mount.
  useEffect(() => {
    const demoOn = isDemoMode();
    setIsDemo(demoOn);
    setInstalled(!!getInjected() || hasReown());
    if (demoOn) {
      startDemo();
      return;
    }

    // Reown and the injected wallet are mutually exclusive, so they can't race.
    if (hasReown()) {
      let cleanup: (() => void) | undefined;
      let cancelled = false;
      void import("@/lib/reown-client")
        .then(async ({ initializeReown }) => {
          const off = await initializeReown((s) => applyWallet(s.provider, s.address, s.chainId));
          if (cancelled) off();
          else cleanup = off;
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
        cleanup?.();
      };
    }

    const eth = getInjected();
    if (!eth) return;
    if (getFlag()) {
      eth
        .request({ method: "eth_accounts" })
        .then(async (accs) => {
          const first = (accs as string[])?.[0];
          if (!first) return;
          const cid = (await eth.request({ method: "eth_chainId" })) as string;
          applyWallet(eth, first, Number(cid));
        })
        .catch(() => undefined);
    }
    const onAccounts = (...args: unknown[]) => {
      const first = (args[0] as string[] | undefined)?.[0] ?? null;
      setAddress(first);
      if (!first) setFlag(false);
    };
    const onChain = (...args: unknown[]) => setChainId(Number(args[0]));
    eth.on?.("accountsChanged", onAccounts);
    eth.on?.("chainChanged", onChain);
    return () => {
      eth.removeListener?.("accountsChanged", onAccounts);
      eth.removeListener?.("chainChanged", onChain);
    };
  }, [applyWallet, startDemo]);

  const connect = useCallback(async () => {
    if (isDemoMode()) {
      setIsDemo(true);
      startDemo();
      return;
    }
    setIsConnecting(true);
    try {
      if (hasReown()) {
        const { openReownWallet } = await import("@/lib/reown-client");
        const r = await openReownWallet();
        applyWallet(r.provider, r.address, r.chainId);
      } else {
        const eth = getInjected();
        if (!eth) throw new Error("No wallet found. Install a browser wallet or set VITE_REOWN_PROJECT_ID.");
        const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
        const cid = (await eth.request({ method: "eth_chainId" })) as string;
        applyWallet(eth, accounts?.[0] ?? null, Number(cid));
      }
    } finally {
      setIsConnecting(false);
    }
  }, [applyWallet, startDemo]);

  const disconnect = useCallback(async () => {
    applyWallet(null, null, null);
    if (hasReown()) {
      try {
        const { closeReownWallet } = await import("@/lib/reown-client");
        await closeReownWallet();
      } catch {
        /* already disconnected */
      }
    }
  }, [applyWallet]);

  const setDemoAccount = useCallback((a: string) => {
    demoSession.account = a;
    setDemoAccountState(a);
    setAddress(a);
    setActiveWalletProvider(null);
  }, []);

  const switchNetwork = useCallback(async () => {
    const eth = (getActiveWalletProvider() ?? getInjected()) as EthereumProvider | undefined;
    if (!eth) throw new Error("No wallet found.");
    const hex = `0x${CONFIG.chainId.toString(16)}`;
    try {
      await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
    } catch (e) {
      const code = (e as { code?: number }).code;
      if (code !== 4902 && code !== -32603) throw e; // e.g. 4001 = user rejected
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: hex,
            chainName: CONFIG.chainName,
            nativeCurrency: CONFIG.chainCurrency,
            rpcUrls: [CONFIG.rpcUrl],
            blockExplorerUrls: [CONFIG.explorerBaseUrl],
          },
        ],
      });
    }
  }, []);

  const wrongNetwork = !isDemo && address != null && chainId != null && chainId !== CONFIG.chainId;

  return (
    <WalletContext.Provider
      value={{
        address,
        chainId,
        isDemo,
        installed,
        isConnecting,
        wrongNetwork,
        connect,
        disconnect,
        switchNetwork,
        demoAccount,
        setDemoAccount,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside <WalletProvider>");
  return ctx;
}