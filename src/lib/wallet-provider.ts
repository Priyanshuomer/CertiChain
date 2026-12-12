interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
}

let activeProvider: EthereumProvider | null = null;

export function setActiveWalletProvider(provider: EthereumProvider | null) {
  activeProvider = provider;
}

export function getActiveWalletProvider() {
  return activeProvider;
}

export type WalletProviderLike = EthereumProvider;