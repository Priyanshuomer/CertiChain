import { CONFIG } from "@/config/contracts";
import type { WalletProviderLike } from "@/lib/wallet-provider";

export interface WalletSnapshot {
  address: string | null;
  chainId: number | null;
  provider: WalletProviderLike | null;
}

type SnapshotListener = (snapshot: WalletSnapshot) => void;

let appKit: import("@reown/appkit").AppKit | null = null;
let appKitPromise: Promise<import("@reown/appkit").AppKit> | null = null;
const listeners = new Set<SnapshotListener>();

function snapshot(): WalletSnapshot {
  if (!appKit) return { address: null, chainId: null, provider: null };
  const account = appKit.getAccount("eip155");
  return {
    address: account?.address ?? null,
    chainId: Number(appKit.getChainId() ?? 0) || null,
    provider: (appKit.getWalletProvider() as WalletProviderLike | undefined) ?? null,
  };
}

function publishSnapshot() {
  const current = snapshot();
  listeners.forEach((listener) => listener(current));
}

async function getAppKit() {
  if (appKit) return appKit;
  if (appKitPromise) return appKitPromise;
  const projectId = import.meta.env["VITE_REOWN_PROJECT_ID"] as string | undefined;
  if (!projectId)
    throw new Error("Reown is not configured yet. Use an installed wallet or add the Reown project ID.");

  appKitPromise = (async () => {
    const [{ createAppKit }, { EthersAdapter }, { defineChain }] = await Promise.all([
      import("@reown/appkit/react"),
      import("@reown/appkit-adapter-ethers"),
      import("@reown/appkit/networks"),
    ]);
    const network = defineChain({
      id: CONFIG.chainId,
      caipNetworkId: `eip155:${CONFIG.chainId}`,
      chainNamespace: "eip155",
      name: CONFIG.chainName,
      nativeCurrency: CONFIG.chainCurrency,
      rpcUrls: { default: { http: [CONFIG.rpcUrl] } },
      blockExplorers: {
        default: { name: `${CONFIG.chainName} Explorer`, url: CONFIG.explorerBaseUrl },
      },
    });
    const instance = createAppKit({
      adapters: [new EthersAdapter() as never],
      networks: [network],
      projectId,
      metadata: {
        name: "CertiChain",
        description: "Soulbound certificates on-chain",
        url: typeof window === "undefined" ? "https://certichain.app" : window.location.origin,
        icons: [],
      },
      features: { analytics: false },
    });
    appKit = instance;
    instance.subscribeAccount(publishSnapshot, "eip155");
    instance.subscribeNetwork(publishSnapshot);
    return instance;
  })();

  try {
    return await appKitPromise;
  } catch (error) {
    appKitPromise = null;
    throw error;
  }
}

export async function initializeReown(listener: SnapshotListener) {
  await getAppKit();
  listeners.add(listener);
  listener(snapshot());
  return () => {
    listeners.delete(listener);
  };
}

/** Opens the connect modal and resolves once a wallet is actually connected. */
// export async function openReownWallet(): Promise<WalletSnapshot> {
//   const instance = await getAppKit();
//   const existing = snapshot();
//   if (existing.address && existing.provider) return existing;

//   return new Promise<WalletSnapshot>((resolve, reject) => {
//     let settled = false;
//     const stops: Array<() => void> = [];

//     const finish = (action: () => void) => {
//       if (settled) return;
//       settled = true;
//       stops.forEach((stop) => stop());
//       action();
//     };

//     const connected = () => {
//       const s = snapshot();
//       return s.address && s.provider ? s : null;
//     };

//     const check = () => {
//       const s = connected();
//       if (s) finish(() => resolve(s));
//     };

//     // Backstop: the account and provider can arrive a moment apart.
//     const poll = setInterval(check, 500);
//     stops.push(() => clearInterval(poll));

//     const timeout = setTimeout(
//       () => finish(() => reject(new Error("Wallet connection timed out."))),
//       120_000
//     );
//     stops.push(() => clearTimeout(timeout));

//     const offAccount = instance.subscribeAccount(check, "eip155") as unknown;
//     if (typeof offAccount === "function") stops.push(offAccount as () => void);

//     // If the modal closes without a connection, treat it as cancelled.
//     const offState = instance.subscribeState((state: { open?: boolean }) => {
//       if (state.open === false) {
//         setTimeout(() => {
//           const s = connected();
//           finish(() => (s ? resolve(s) : reject(new Error("Wallet connection cancelled."))));
//         }, 400);
//       }
//     }) as unknown;
//     if (typeof offState === "function") stops.push(offState as () => void);

//     instance.open({ view: "Connect" }).catch((e: unknown) => finish(() => reject(e)));
//   });
// }



export async function openReownWallet(): Promise<WalletSnapshot> {
  const instance = await getAppKit();

  const existing = snapshot();
  if (existing.address && existing.provider) return existing;

  return new Promise<WalletSnapshot>((resolve, reject) => {
    let settled = false;
    const stops: Array<() => void> = [];

    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      stops.forEach((stop) => stop());
      action();
    };

    const connected = () => {
      const s = snapshot();
      return s.address && s.provider ? s : null;
    };

    const check = () => {
      const s = connected();
      if (s) finish(() => resolve(s));
    };

    // Check immediately and periodically.
    const poll = setInterval(check, 250);
    stops.push(() => clearInterval(poll));

    const timeout = setTimeout(
      () => finish(() => reject(
        new Error("Wallet connection timed out.")
      )),
      120_000
    );
    stops.push(() => clearTimeout(timeout));

    const offAccount = instance.subscribeAccount(check, "eip155");
    if (typeof offAccount === "function") {
      stops.push(offAccount);
    }

    const offNetwork = instance.subscribeNetwork(check);
    if (typeof offNetwork === "function") {
      stops.push(offNetwork);
    }

    const offState = instance.subscribeState(
      (state: { open?: boolean }) => {
        if (state.open === false) {
          // Allow account/provider state to settle after modal closes.
          setTimeout(() => {
            check();

            if (!settled) {
              finish(() => reject(
                new Error("Wallet connection cancelled or provider unavailable.")
              ));
            }
          }, 1500);
        }
      }
    );

    if (typeof offState === "function") {
      stops.push(offState);
    }

    instance.open({ view: "Connect" })
      .then(check)
      .catch((error: unknown) => {
        finish(() => reject(error));
      });
  });
}


export async function closeReownWallet() {
  if (appKit) {
    await appKit.disconnect("eip155");
    publishSnapshot();
  }
}

export function hasReownProjectId() {
  return Boolean(import.meta.env["VITE_REOWN_PROJECT_ID"] as string | undefined);
}