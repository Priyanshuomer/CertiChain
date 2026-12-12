/**
 * CertiChain contract configuration.
 * Values come from .env (VITE_*), falling back to the placeholders below.
 * While the addresses are placeholders, the app runs in demo mode so every
 * screen can be previewed with mock data.
 *
 * Everything here ends up in the browser bundle, so never put secrets in it.
 */
const env = import.meta.env as Record<string, string | undefined>;

export const CONFIG = {
  chainId: Number(env["VITE_CHAIN_ID"] ?? 11155111), // Sepolia, change to your deployment chain
  chainName: env["VITE_CHAIN_NAME"] ?? "Sepolia",
  chainCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
  rpcUrl: env["VITE_RPC_URL"] ?? "https://ethereum-sepolia-rpc.publicnode.com", // read-only RPC for the wallet-less Verify page
  explorerBaseUrl: env["VITE_EXPLORER_URL"] ?? "https://sepolia.etherscan.io",
  registryAddress: env["VITE_REGISTRY_ADDRESS"] ?? "0xYOUR_REGISTRY_ADDRESS",
  nftAddress: env["VITE_NFT_ADDRESS"] ?? "0xYOUR_NFT_ADDRESS",
  ipfsGateway: "https://gateway.pinata.cloud/ipfs/",
  ipfsGatewayFallbacks: [
    "https://dweb.link/ipfs/",
    "https://w3s.link/ipfs/",
    "https://ipfs.io/ipfs/",
  ],
  /** Certificates per bulkMintCertificates transaction */
  bulkChunkSize: 25,
  /** Block range scanned for events. Public RPCs usually cap getLogs at ~10k blocks. */
  eventBlockRange: 9_000,
  /** Metadata/other gateways timeout in ms */
  ipfsTimeout: 8_000,
};

const isRealAddress = (a: string) =>
  /^0x[0-9a-fA-F]{40}$/.test(a) && !a.includes("YOUR");

export const contractsConfigured = () =>
  isRealAddress(CONFIG.registryAddress) && isRealAddress(CONFIG.nftAddress);

export const explorerAddressUrl = (a: string) =>
  `${CONFIG.explorerBaseUrl}/address/${a}`;
export const explorerTxUrl = (h: string) => `${CONFIG.explorerBaseUrl}/tx/${h}`;
export const explorerTokenUrl = (id: number | string) =>
  `${CONFIG.explorerBaseUrl}/token/${CONFIG.nftAddress}?a=${id}`;

export const verifyUrl = (tokenId: number | string) => {
  const origin =
    typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/verify/${tokenId}`;
};