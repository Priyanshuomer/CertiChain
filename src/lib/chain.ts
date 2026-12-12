/**
 * Unified read/write layer over the deployed contracts or demo mode.
 * Pages call these functions from TanStack Query callbacks; nothing
 * here touches browser APIs at module scope.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { ethers } from "ethers";
import { CONFIG, contractsConfigured } from "@/config/contracts";
import { NFT_ABI, REGISTRY_ABI } from "@/abi";
import { getDemoChain } from "./demo";
import type {
  CertificateInfo,
  ChainEvent,
  OrgRecordInfo,
} from "./types";
import { getActiveWalletProvider } from "./wallet-provider";

let readProvider: ethers.JsonRpcProvider | null = null;

export function getReadProvider() {
  if (!readProvider)
    readProvider = new ethers.JsonRpcProvider(CONFIG.rpcUrl, CONFIG.chainId, {
      staticNetwork: true,
    });
  return readProvider;
}

export function getRegistryRead() {
  return new ethers.Contract(CONFIG.registryAddress, REGISTRY_ABI, getReadProvider());
}

export function getNFTRead() {
  return new ethers.Contract(CONFIG.nftAddress, NFT_ABI, getReadProvider());
}

function injected() {
  if (typeof window === "undefined") return undefined;
  return getActiveWalletProvider() ?? (window as unknown as { ethereum?: any }).ethereum;
}

export async function getSigner() {
  const eth = injected();
  if (!eth) throw new Error("No wallet found. Connect a wallet first.");
  const provider = new ethers.BrowserProvider(eth as any, "any");
  const network = await provider.getNetwork();
  if (Number(network.chainId) !== CONFIG.chainId)
    throw new Error(`Wrong network. Switch your wallet to ${CONFIG.chainName}.`);
  return provider.getSigner();
}

export async function getSignerRegistry() {
  return new ethers.Contract(CONFIG.registryAddress, REGISTRY_ABI, await getSigner());
}

export async function getSignerNFT() {
  return new ethers.Contract(CONFIG.nftAddress, NFT_ABI, await getSigner());
}

export function isDemoMode(): boolean {
  if (!contractsConfigured()) return true;
  if (typeof window === "undefined") return false;
  if (import.meta.env.PROD) return false; // a live site must never show mock data
  try {
    const t = localStorage.getItem("certichain-demo");
    if (t === "on") return true;
    if (t === "off") return false;
  } catch {
    /* ignore */
  }
  return false;
}

export function setDemoModePref(on: boolean) {
  try {
    localStorage.setItem("certichain-demo", on ? "on" : "off");
  } catch {
    /* ignore */
  }
}


export async function fetchNftRegistry(): Promise<string | null> {
  if (isDemoMode()) return demo().nft.registry();
  return ((await (getNFTRead() as any).registry().catch(() => null)) as string | null) ?? null;
}

export const demo = () => getDemoChain();

function statusOf(revoked: boolean, expiry: number): CertificateInfo["status"] {
  if (revoked) return "revoked";
  if (expiry !== 0 && Date.now() / 1000 > expiry) return "expired";
  return "valid";
}

// ── Stats ──

export interface ChainStats {
  totalMinted: number;
  totalOrgs: number;
  approvedOrgs: number;
}

export async function fetchStats(): Promise<ChainStats> {
  if (isDemoMode()) {
    const d = demo();
    const approved = await d.registry.getApprovedOrgs();
    return {
      totalMinted: await d.nft.totalMinted(),
      totalOrgs: await d.registry.totalOrgs(),
      approvedOrgs: approved.length,
    };
  }
  const nft = getNFTRead() as any;
  const reg = getRegistryRead() as any;
  const [totalMinted, totalOrgs, approvedOrgs] = await Promise.all([
    nft.totalMinted(),
    reg.totalOrgs(),
    reg.getApprovedOrgs(),
  ]);
  return {
    totalMinted: Number(totalMinted),
    totalOrgs: Number(totalOrgs),
    approvedOrgs: (approvedOrgs as string[]).length,
  };
}

// ── Certificates ──

export async function fetchCertificate(
  tokenId: number
): Promise<CertificateInfo | null> {
  if (isDemoMode()) {
    try {
      const [org, student, uri, revoked, expiry] =
        await demo().nft.getCertificateDetails(tokenId);
      const issuerStatus = await demo().registry.getOrgStatus(org);
      const issuedAt = demo().tokens.get(tokenId)?.issuedAt ?? null;
      return { tokenId, org, student, uri, revoked, expiry, status: statusOf(revoked, expiry), issuerStatus, mintedAt: issuedAt };
    } catch {
      return null;
    }
  }
  const nft = getNFTRead() as any;
  let raw: any;
    try {
    raw = await nft.getCertificateDetails(tokenId);
  } catch (e: any) {
    if (e?.code === "CALL_EXCEPTION" || e?.revert?.name === "TokenDoesNotExist") return null;
    throw e; // network/RPC failure: the page should show an error and a retry button
  }
  const [org, student, uri, revoked, expiry] = raw;
  let issuerStatus: CertificateInfo["issuerStatus"] = 0;
  try {
    issuerStatus = Number(await (getRegistryRead() as any).getOrgStatus(org)) as CertificateInfo["issuerStatus"];
  } catch {
    /* keep unregistered */
  }
  let mintedAt: number | null = null;
  try {
    const head = await getReadProvider().getBlockNumber();
    const evts = await nft.queryFilter(
      nft.filters.CertificateMinted(tokenId),
      Math.max(0, head - CONFIG.eventBlockRange)
    );
    if (evts.length > 0) {
      const block = await getReadProvider().getBlock(evts[0].blockNumber);
      mintedAt = block?.timestamp ?? null;
    }
  } catch {
    /* optional */
  }
  return {
    tokenId,
    org,
    student,
    uri,
    revoked,
    expiry: Number(expiry),
    status: statusOf(revoked, Number(expiry)),
    issuerStatus,
    mintedAt,
  };
}

export async function fetchCertificates(
  tokenIds: number[]
): Promise<CertificateInfo[]> {
  return (await Promise.all(tokenIds.map((t) => fetchCertificate(t)))).filter(
    (c): c is CertificateInfo => c !== null
  );
}

export async function fetchStudentCertificates(address: string): Promise<number[]> {
  if (isDemoMode()) return demo().nft.getStudentCertificates(address);
  const ids = await (getNFTRead() as any).getStudentCertificates(address);
  return (ids as bigint[]).map(Number).reverse();
}

export async function fetchOrgCertificates(address: string): Promise<number[]> {
  if (isDemoMode()) return demo().nft.getOrgMintedCertificates(address);
  const ids = await (getNFTRead() as any).getOrgMintedCertificates(address);
  return (ids as bigint[]).map(Number).reverse();
}

// ── Organisations ──

function recordFromTuple(t: any): OrgRecordInfo {
  return {
    wallet: t[0] ?? t.wallet,
    status: Number(t[1] ?? t.status),
    orgCode: t[2] ?? t.orgCode,
    registeredAt: Number(t[3] ?? t.registeredAt),
    updatedAt: Number(t[4] ?? t.updatedAt),
    name: null,
  };
}

export async function fetchOrgStatus(address: string): Promise<0 | 1 | 2 | 3> {
  if (isDemoMode()) return demo().registry.getOrgStatus(address);
  return Number(await (getRegistryRead() as any).getOrgStatus(address)) as 0 | 1 | 2 | 3;
}

export async function fetchOrgRecord(address: string): Promise<OrgRecordInfo | null> {
  if (isDemoMode()) {
    try {
      const r = await demo().registry.getOrgRecord(address);
      return { ...r };
    } catch {
      return null;
    }
  }
  try {
    return recordFromTuple(await (getRegistryRead() as any).getOrgRecord(address));
  } catch {
    return null;
  }
}

export async function fetchOrgRecordByCode(code: string): Promise<OrgRecordInfo | null> {
  if (isDemoMode()) {
    try {
      const r = await demo().registry.getOrgRecordByCode(code);
      return { ...r };
    } catch {
      return null;
    }
  }
  try {
    return recordFromTuple(await (getRegistryRead() as any).getOrgRecordByCode(code));
  } catch {
    return null;
  }
}

export async function fetchOrgCode(address: string): Promise<string> {
  if (isDemoMode()) return demo().registry.getOrgCode(address);
  return (await (getRegistryRead() as any).getOrgCode(address)) as string;
}

export async function fetchAllOrgRecords(): Promise<OrgRecordInfo[]> {
  if (isDemoMode()) {
    const d = demo();
    return d.allOrgWallets.map((w) => ({ ...d.orgs.get(w)! }));
  }
  const reg = getRegistryRead() as any;
  const wallets: string[] = await reg.allOrgs();
  const records: (OrgRecordInfo | null)[] = await Promise.all(
    (wallets as string[]).map(async (w) => {
      try {
        return recordFromTuple(await reg.getOrgRecord(w));
      } catch {
        return null;
      }
    })
  );
  return records.filter((r): r is OrgRecordInfo => r !== null);
}

export async function fetchOrgWalletsByStatus(status: 1 | 2 | 3): Promise<string[]> {
  if (isDemoMode()) {
    const d = demo();
    if (status === 1) return d.registry.getPendingOrgs();
    if (status === 2) return d.registry.getApprovedOrgs();
    return d.registry.getBlockededOrgs();
  }
  const reg = getRegistryRead() as any;
  if (status === 1) return (await reg.getPendingOrgs()) as string[];
  if (status === 2) return (await reg.getApprovedOrgs()) as string[];
  return (await reg.getBlockededOrgs()) as string[];
}

export async function fetchOwners(): Promise<{
  registryOwner: string | null;
  nftOwner: string | null;
}> {
  if (isDemoMode()) {
    const d = demo();
    return { registryOwner: await d.registry.owner(), nftOwner: await d.nft.owner() };
  }
  const [registryOwner, nftOwner] = await Promise.all([
    (getRegistryRead() as any).owner().catch(() => null),
    (getNFTRead() as any).owner().catch(() => null),
  ]);
  return { registryOwner, nftOwner };
}

// ── Events ──

export async function fetchEvents(): Promise<ChainEvent[]> {
  if (isDemoMode()) {
    return demo()
      .getEvents()
      .map((e) => ({ ...e }) as ChainEvent);
  }
  const provider = getReadProvider();
  const reg = getRegistryRead() as any;
  const nft = getNFTRead() as any;
  const head = await provider.getBlockNumber();
  const from = Math.max(0, head - CONFIG.eventBlockRange);
  const [
    orgRegistered, orgApproved, orgBlocked, orgWalletUpdated,
    minted, revoked, reinstated,
  ] = await Promise.all([
    reg.queryFilter(reg.filters.OrgRegistered, from).catch(() => []),
    reg.queryFilter(reg.filters.OrgApproved, from).catch(() => []),
    reg.queryFilter(reg.filters.OrgBlocked, from).catch(() => []),
    reg.queryFilter(reg.filters.OrgWalletUpdated, from).catch(() => []),
    nft.queryFilter(nft.filters.CertificateMinted, from).catch(() => []),
    nft.queryFilter(nft.filters.CertificateRevoked, from).catch(() => []),
    nft.queryFilter(nft.filters.CertificateReinstated, from).catch(() => []),
  ]);

  const blocks = new Map<number, number>();
  const tsOf = async (n: number) => {
    if (!blocks.has(n)) blocks.set(n, (await provider.getBlock(n))?.timestamp ?? 0);
    return blocks.get(n)!;
  };

  const events: ChainEvent[] = [];
  const push = async (kind: ChainEvent["kind"], logs: any[], map: (a: any) => Partial<ChainEvent>) => {
    for (const log of logs) {
      const ev = log as ethers.EventLog;
      const args = ev.args as unknown as Record<string, unknown>;
      events.push({
        kind,
        ts: await tsOf(ev.blockNumber),
        txHash: ev.transactionHash,
        ...map(args),
      });
    }
  };
  await Promise.all([
    push("OrgRegistered", orgRegistered, (a) => ({ orgCode: a.orgCode, wallet: a.wallet })),
    push("OrgApproved", orgApproved, (a) => ({ orgCode: a.orgCode, wallet: a.wallet })),
    push("OrgBlocked", orgBlocked, (a) => ({ orgCode: a.orgCode, wallet: a.wallet, reason: a.reason })),
    push("OrgWalletUpdated", orgWalletUpdated, (a) => ({ orgCode: a.orgCode, wallet: a.oldWallet, by: a.newWallet })),
    push("CertificateMinted", minted, (a) => ({ tokenId: Number(a.tokenId), org: a.orgAddress, student: a.studentAddress, uri: a.tokenURI, expiry: Number(a.expiryTimestamp) })),
    push("CertificateRevoked", revoked, (a) => ({ tokenId: Number(a.tokenId), by: a.revokedBy })),
    push("CertificateReinstated", reinstated, (a) => ({ tokenId: Number(a.tokenId), by: a.reinstatedBy })),
  ]);
  events.sort((a, b) => b.ts - a.ts);
  return events;
}

/** Parse CertificateMinted logs out of a transaction receipt. */
export function parseMintedFromReceipt(
  receipt: Record<string, unknown> | null
): { tokenId: number; student: string; uri: string }[] {
  if (!receipt) return [];
  const logs = (receipt["logs"] as Record<string, any>[] | undefined) ?? [];
  if ((receipt["__demo"] as boolean | undefined) === true) {
    return logs
      .filter((l) => l["event"] === "CertificateMinted")
      .map((l) => ({
        tokenId: Number(l["tokenId"]),
        student: l["student"] as string,
        uri: l["uri"] as string,
      }));
  }
  const iface = new ethers.Interface(NFT_ABI);
  const out: { tokenId: number; student: string; uri: string }[] = [];
  for (const log of logs) {
    try {
      const parsed = iface.parseLog({
        topics: log["topics"] as string[],
        data: log["data"] as string,
      });
      if (parsed && parsed.name === "CertificateMinted") {
        const a = parsed.args as unknown as Record<string, unknown>;
        out.push({
          tokenId: Number(a["tokenId"]),
          student: a["studentAddress"] as string,
          uri: a["tokenURI"] as string,
        });
      }
    } catch {
      /* not ours */
    }
  }
  return out;
}

// ── Writes (demo-aware; return a tx with hash/wait for TxButton/useTx) ──

export async function writeMintCertificate(student: string, uri: string, expiry: number) {
  if (isDemoMode()) return demo().mintCertificate(student, uri, expiry);
  const nft = (await getSignerNFT()) as any;
  return nft.mintCertificate(student, uri, expiry);
}

export async function writeBulkMintCertificates(students: string[], uris: string[], expiries: number[]) {
  if (isDemoMode()) return demo().bulkMintCertificates(students, uris, expiries);
  const nft = (await getSignerNFT()) as any;
  return nft.bulkMintCertificates(students, uris, expiries);
}

export async function writeRevokeCertificate(tokenId: number) {
  if (isDemoMode()) return demo().revokeCertificate(tokenId);
  const nft = (await getSignerNFT()) as any;
  return nft.revokeCertificate(tokenId);
}

export async function writeReinstateCertificate(tokenId: number) {
  if (isDemoMode()) return demo().reinstateCertificate(tokenId);
  const nft = (await getSignerNFT()) as any;
  return nft.reinstateCertificate(tokenId);
}

export async function writeRegisterOrg(wallet: string, orgCode: string) {
  if (isDemoMode()) return demo().registerOrg(wallet, orgCode);
  const reg = (await getSignerRegistry()) as any;
  return reg.registerOrg(wallet, orgCode);
}

export async function writeApproveOrg(wallet: string) {
  if (isDemoMode()) return demo().approveOrg(wallet);
  const reg = (await getSignerRegistry()) as any;
  return reg.approveOrg(wallet);
}

export async function writeBlockOrg(wallet: string, reason: string) {
  if (isDemoMode()) return demo().blockOrg(wallet, reason);
  const reg = (await getSignerRegistry()) as any;
  return reg.blockOrg(wallet, reason);
}

export async function writeUpdateOrgWallet(orgCode: string, newWallet: string) {
  if (isDemoMode()) return demo().updateOrgWallet(orgCode, newWallet);
  const reg = (await getSignerRegistry()) as any;
  return reg.updateOrgWallet(orgCode, newWallet);
}

export async function writeSetRegistry(newRegistry: string) {
  if (isDemoMode()) return demo().setRegistry(newRegistry);
  const nft = (await getSignerNFT()) as any;
  return nft.setRegistry(newRegistry);
}
