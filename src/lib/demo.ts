/**
 * Demo mode — an in-memory stand-in for the deployed contracts.
 * Lets every screen (all four portals, bulk minting, admin actions)
 * be previewed with realistic mock data before CONFIG points at a
 * real deployment. Writes mutate this mock state directly.
 */
import { keccak256, toUtf8Bytes } from "ethers";
import type { CertMetadata } from "./types";

export interface DemoOrgRecord {
  wallet: string;
  status: 0 | 1 | 2 | 3;
  orgCode: string;
  registeredAt: number;
  updatedAt: number;
  name: string | null;
}

export interface DemoToken {
  tokenId: number;
  org: string;
  student: string;
  uri: string;
  revoked: boolean;
  expiry: number;
  issuedAt: number;
}

export interface DemoEvent {
  kind:
    | "OrgRegistered"
    | "OrgApproved"
    | "OrgBlocked"
    | "OrgWalletUpdated"
    | "CertificateMinted"
    | "CertificateRevoked"
    | "CertificateReinstated";
  ts: number;
  orgCode?: string;
  wallet?: string;
  tokenId?: number;
  org?: string;
  student?: string;
  uri?: string;
  expiry?: number;
  reason?: string;
  by?: string;
}

const DAY = 86_400;
const now = Math.floor(Date.now() / 1000);

export const DEMO_ACCOUNTS = [
  {
    address: "0xaaaa0000000000000000000000000000000aa1",
    label: "Admin · contract owner",
  },
  {
    address: "0xbbbb00000000000000000000000000000000b1",
    label: "Global Tech Institute · approved org",
  },
  {
    address: "0xbbbb00000000000000000000000000000000b2",
    label: "Sunrise Academy · pending org",
  },
  {
    address: "0xbbbb00000000000000000000000000000000b3",
    label: "Northvale University · blocked org",
  },
  {
    address: "0xcccc00000000000000000000000000000000c1",
    label: "Maya Sharma · student",
  },
  {
    address: "0xcccc00000000000000000000000000000000c2",
    label: "Diego Ramírez · student",
  },
];

export const demoSession = {
  account: null as string | null,
  /** counter used to fake tx hashes */
  txCounter: 0,
};

function demoError(name: string, message?: string): Error {
  const e = new Error(message ?? name) as Error & { errorName?: string };
  e.errorName = name;
  return e;
}

function demoTx(logs: Record<string, unknown>[]) {
  const hash = `0xdemo${String(++demoSession.txCounter).padStart(6, "0")}`;
  return {
    hash,
    wait: async () => ({ hash, logs, __demo: true }),
  };
}

class DemoChain {
  orgs = new Map<string, DemoOrgRecord>();
  codeToWallet = new Map<string, string>();
  allOrgWallets: string[] = [];
  tokens = new Map<number, DemoToken>();
  studentTokens = new Map<string, number[]>();
  orgTokens = new Map<string, number[]>();
  metadata = new Map<string, CertMetadata>();
  usedSignatures = new Set<string>();
  events: DemoEvent[] = [];
  registryAddress = "0xdead00000000000000000000000000000000fee1";
  nextTokenId = 0;
  registryOwner = DEMO_ACCOUNTS[0]!.address;
  nftOwner = DEMO_ACCOUNTS[0]!.address;

  seed() {
    const code = (s: string) => keccak256(toUtf8Bytes(s));
    const orgs: [string, 1 | 2 | 3, string, string | null, string | null][] = [
      ["0xbbbb00000000000000000000000000000000b1", 2, "ORG-GTI", "Global Tech Institute", null],
      ["0xbbbb00000000000000000000000000000000b2", 1, "ORG-SUN", "Sunrise Academy", null],
      ["0xbbbb00000000000000000000000000000000b3", 3, "ORG-NVU", "Northvale University", "License audit failed"],
      ["0xbbbb00000000000000000000000000000000b4", 2, "ORG-CCL", "CodeCamp Labs", null],
    ];
    orgs.forEach(([wallet, status, slug, name, reason], i) => {
      const orgCode = code(`${slug}-${1000 + i}`);
      const registeredAt = now - (120 - i * 10) * DAY;
      this.orgs.set(wallet, {
        wallet, status, orgCode,
        registeredAt,
        updatedAt: registeredAt + 3 * DAY,
        name,
      });
      this.codeToWallet.set(orgCode, wallet);
      this.allOrgWallets.push(wallet);
      this.events.push({ kind: "OrgRegistered", ts: registeredAt, orgCode, wallet });
      if (status === 2 || status === 3)
        this.events.push({ kind: "OrgApproved", ts: registeredAt + 2 * DAY, orgCode, wallet });
      if (status === 3) {
        const ev: DemoEvent = { kind: "OrgBlocked", ts: registeredAt + 10 * DAY, orgCode, wallet };
        if (reason) ev.reason = reason;
        this.events.push(ev);
      }
    });

    const GTI = orgs[0]![0]!;
    const CCL = orgs[3]![0]!;
    const s1 = "0xcccc00000000000000000000000000000000c1";
    const s2 = "0xcccc00000000000000000000000000000000c2";

    const certs: [string, string, string, number, number | 0, string, string, string][] = [
      // org, student, title, daysAgo, expiryOffset(0=none), course, grade, studentName
      [GTI, s1, "Full-Stack Web Development", 100, 0, "Full-Stack Web Development", "A", "Maya Sharma"],
      [GTI, s1, "Cloud Architecture Fundamentals", 92, 5 * 365 * DAY, "Cloud Architecture", "A-", "Maya Sharma"],
      [GTI, s1, "Data Structures & Algorithms", 80, 0, "Computer Science Core", "B+", "Maya Sharma"],
      [GTI, s1, "Applied Machine Learning", 60, 2 * 365 * DAY, "Machine Learning", "A", "Maya Sharma"],
      [GTI, s2, "UI/UX Design Foundations", 95, 0, "Design", "B", "Diego Ramírez"],
      [GTI, s2, "Blockchain Development Basics", 70, 3 * 365 * DAY, "Blockchain", "A-", "Diego Ramírez"],
      [GTI, s2, "Cybersecurity Essentials", 40, 20 * DAY, "Security", "B+", "Diego Ramírez"],
      [GTI, s2, "Technical Writing", 12, 0, "Communication", "A", "Diego Ramírez"],
      [GTI, s1, "Database Systems", 88, 0, "Computer Science Core", "B", "Maya Sharma"],
      [GTI, s1, "DevOps & CI/CD Pipelines", 55, 30 * DAY, "DevOps", "B+", "Maya Sharma"],
      [GTI, s2, "React Native Mobile Apps", 30, 0, "Mobile", "A-", "Diego Ramírez"],
      [CCL, s1, "Intro to Python", 75, 0, "Programming", "A", "Maya Sharma"],
      [CCL, s2, "Prompt Engineering Workshop", 25, 0, "AI Tools", "B", "Diego Ramírez"],
      [CCL, s1, "SQL for Analysts", 15, 0, "Data", "B+", "Maya Sharma"],
      // revoked
      [GTI, s1, "Legacy PHP Certification", 110, 0, "Web", "C", "Maya Sharma"],
      [CCL, s2, "Experimental Beta Track", 65, 0, "Experimental", "—", "Diego Ramírez"],
    ];

    certs.forEach(([org, student, title, daysAgo, expiryOffset, course, grade, studentName], i) => {
      const tokenId = this.nextTokenId++;
      const issuedAt = now - daysAgo * DAY;
      const uri = `demo://cert/${tokenId}`;
      const orgName = this.orgs.get(org)?.name ?? "CertiChain Org";
      this.tokens.set(tokenId, { tokenId, org, student, uri, revoked: false, expiry: expiryOffset ? issuedAt + expiryOffset : 0, issuedAt });
      this.studentTokens.set(student, [...(this.studentTokens.get(student) ?? []), tokenId]);
      this.orgTokens.set(org, [...(this.orgTokens.get(org) ?? []), tokenId]);
      this.metadata.set(uri, {
        name: title,
        description: `${studentName} has successfully completed ${title}. This credential is recorded on-chain and is non-transferable.`,
        student_name: studentName,
        issuer_name: orgName,
        course,
        grade,
        issue_date: new Date(issuedAt * 1000).toISOString().slice(0, 10),
        attributes: [
          { trait_type: "Course", value: course },
          { trait_type: "Grade", value: grade },
          { trait_type: "Issuer", value: orgName },
          { trait_type: "Soulbound", value: "Yes" },
        ],
      });
      this.events.push({ kind: "CertificateMinted", ts: issuedAt, tokenId, org, student, uri, expiry: expiryOffset ? issuedAt + expiryOffset : 0 });
    });

    this.events.push({ kind: "CertificateRevoked", ts: now - 5 * DAY, tokenId: 14, by: GTI });
    this.tokens.get(14)!.revoked = true;
    this.events.push({ kind: "CertificateRevoked", ts: now - 3 * DAY, tokenId: 15, by: CCL });
    this.tokens.get(15)!.revoked = true;

    this.events.sort((a, b) => b.ts - a.ts);
  }

  private requireOwner(caller: string | null, which: "registry" | "nft") {
    const owner = which === "registry" ? this.registryOwner : this.nftOwner;
    if (caller?.toLowerCase() !== owner.toLowerCase())
      throw demoError("Unauthorized", "Only the contract owner can perform this action.");
  }

  private requireApproved(caller: string | null) {
    const org = caller ? this.orgs.get(caller) : undefined;
    if (!org || org.status !== 2) throw demoError("NotApprovedOrg");
    return org;
  }

  // ── Registry views ──
  registry = {
    owner: async () => this.registryOwner,
    isApprovedOrg: async (w: string) => this.orgs.get(w)?.status === 2,
    getOrgCode: async (w: string) => this.orgs.get(w)?.orgCode ?? "0x0000000000000000000000000000000000000000000000000000000000000000",
    getOrgWallet: async (c: string) => this.codeToWallet.get(c) ?? "0x0000000000000000000000000000000000000000",
    getOrgStatus: async (w: string) => this.orgs.get(w)?.status ?? 0,
    getOrgRecord: async (w: string): Promise<DemoOrgRecord> => {
      const r = this.orgs.get(w);
      if (!r) throw demoError("OrgNotFound");
      return { ...r };
    },
    getOrgRecordByCode: async (c: string): Promise<DemoOrgRecord> => {
      const w = this.codeToWallet.get(c);
      const r = w ? this.orgs.get(w) : undefined;
      if (!r) throw demoError("OrgNotFound");
      return { ...r };
    },
    totalOrgs: async () => this.allOrgWallets.length,
    allOrgs: async () => [...this.allOrgWallets],
    getOrgs: async (offset: number, limit: number) =>
      this.allOrgWallets.slice(offset, offset + limit),
    getApprovedOrgs: async () =>
      this.allOrgWallets.filter((w) => this.orgs.get(w)!.status === 2),
    getBlockededOrgs: async () =>
      this.allOrgWallets.filter((w) => this.orgs.get(w)!.status === 3),
    getPendingOrgs: async () =>
      this.allOrgWallets.filter((w) => this.orgs.get(w)!.status === 1),
  };

  // ── Registry admin writes (registry owner only) ──
  async registerOrg(wallet: string, orgCode: string) {
    this.requireOwner(demoSession.account, "registry");
    if (!wallet || wallet === "0x0000000000000000000000000000000000000000") throw demoError("ZeroAddress");
    if (!orgCode || orgCode === "0x0000000000000000000000000000000000000000000000000000000000000000") throw demoError("ZeroOrgCode");
    if (this.orgs.has(wallet)) throw demoError("OrgAlreadyRegistered");
    if (this.codeToWallet.has(orgCode)) throw demoError("OrgCodeAlreadyTaken");
    const ts = Math.floor(Date.now() / 1000);
    this.orgs.set(wallet, { wallet, status: 1, orgCode, registeredAt: ts, updatedAt: ts, name: null });
    this.codeToWallet.set(orgCode, wallet);
    this.allOrgWallets.push(wallet);
    this.events.unshift({ kind: "OrgRegistered", ts, orgCode, wallet });
    return demoTx([{ event: "OrgRegistered", orgCode, wallet }]);
  }

  async approveOrg(wallet: string) {
    this.requireOwner(demoSession.account, "registry");
    const r = this.orgs.get(wallet);
    if (!r) throw demoError("OrgNotFound");
    if (r.status === 2) throw demoError("OrgAlreadyApproved");
    if (r.status === 0) throw demoError("OrgNotApprovable");
    r.status = 2;
    r.updatedAt = Math.floor(Date.now() / 1000);
    this.events.unshift({ kind: "OrgApproved", ts: r.updatedAt, orgCode: r.orgCode, wallet });
    return demoTx([{ event: "OrgApproved", orgCode: r.orgCode, wallet }]);
  }

  async blockOrg(wallet: string, reason: string) {
    this.requireOwner(demoSession.account, "registry");
    const r = this.orgs.get(wallet);
    if (!r) throw demoError("OrgNotFound");
    if (r.status === 3) throw demoError("OrgAlreadyBlocked");
    if (r.status === 0) throw demoError("OrgNotBlockable");
    r.status = 3;
    r.updatedAt = Math.floor(Date.now() / 1000);
    this.events.unshift({ kind: "OrgBlocked", ts: r.updatedAt, orgCode: r.orgCode, wallet, reason });
    return demoTx([{ event: "OrgBlocked", orgCode: r.orgCode, wallet, reason }]);
  }

  async updateOrgWallet(orgCode: string, newWallet: string) {
    this.requireOwner(demoSession.account, "registry");
    const oldWallet = this.codeToWallet.get(orgCode);
    if (!oldWallet) throw demoError("OrgNotFound");
    if (this.orgs.has(newWallet)) throw demoError("NewWalletAlreadyRegistered");
    const record = this.orgs.get(oldWallet)!;
    this.orgs.delete(oldWallet);
    record.wallet = newWallet;
    record.updatedAt = Math.floor(Date.now() / 1000);
    this.orgs.set(newWallet, record);
    this.codeToWallet.set(orgCode, newWallet);
    const idx = this.allOrgWallets.indexOf(oldWallet);
    if (idx >= 0) this.allOrgWallets[idx] = newWallet;
    if (demoSession.account?.toLowerCase() === oldWallet.toLowerCase()) demoSession.account = newWallet;
    this.events.unshift({ kind: "OrgWalletUpdated", ts: record.updatedAt, orgCode, wallet: oldWallet, by: newWallet });
    return demoTx([{ event: "OrgWalletUpdated", orgCode, oldWallet, newWallet }]);
  }

  // ── NFT views ──
  nft = {
    owner: async () => this.nftOwner,
    registry: async () => this.registryAddress,
    name: async () => "CertificateNFT",
    symbol: async () => "CERTFI",
    totalMinted: async () => this.nextTokenId,
    balanceOf: async (w: string) => this.studentTokens.get(w)?.length ?? 0,
    ownerOf: async (id: number) => {
      const t = this.tokens.get(id);
      if (!t) throw demoError("TokenDoesNotExist");
      return t.student;
    },
    tokenURI: async (id: number) => {
      const t = this.tokens.get(id);
      if (!t) throw demoError("TokenDoesNotExist");
      return t.uri;
    },
    tokenToOrg: async (id: number) => this.tokens.get(id)?.org ?? "0x0000000000000000000000000000000000000000",
    tokenToStudent: async (id: number) => this.tokens.get(id)?.student ?? "0x0000000000000000000000000000000000000000",
    isRevoked: async (id: number) => this.tokens.get(id)?.revoked ?? false,
    expiryOf: async (id: number) => this.tokens.get(id)?.expiry ?? 0,
    getStudentCertificates: async (s: string) => [...(this.studentTokens.get(s) ?? [])].reverse(),
    getOrgMintedCertificates: async (o: string) => [...(this.orgTokens.get(o) ?? [])].reverse(),
    getIssuer: async (id: number) => {
      const t = this.tokens.get(id);
      if (!t) throw demoError("TokenDoesNotExist");
      return t.org;
    },
    getHolder: async (id: number) => {
      const t = this.tokens.get(id);
      if (!t) throw demoError("TokenDoesNotExist");
      return t.student;
    },
    isValid: async (id: number) => {
      const t = this.tokens.get(id);
      if (!t) return false;
      const notExpired = t.expiry === 0 || Date.now() / 1000 <= t.expiry;
      return !t.revoked && notExpired;
    },
    getCertificateDetails: async (
      id: number
    ): Promise<[string, string, string, boolean, number, boolean]> => {
      const t = this.tokens.get(id);
      if (!t) throw demoError("TokenDoesNotExist");
      const notExpired = t.expiry === 0 || Date.now() / 1000 <= t.expiry;
      return [t.org, t.student, t.uri, t.revoked, t.expiry, !t.revoked && notExpired];
    },
  };

  // ── NFT writes ──
  async mintCertificate(student: string, uri: string, expiry: number) {
    const org = this.requireApproved(demoSession.account);
    if (!student || student === "0x0000000000000000000000000000000000000000") throw demoError("ZeroAddress");
    const tokenId = this.nextTokenId++;
    const ts = Math.floor(Date.now() / 1000);
    this.tokens.set(tokenId, { tokenId, org: org.wallet, student, uri, revoked: false, expiry, issuedAt: ts });
    this.studentTokens.set(student, [...(this.studentTokens.get(student) ?? []), tokenId]);
    this.orgTokens.set(org.wallet, [...(this.orgTokens.get(org.wallet) ?? []), tokenId]);
    this.metadata.set(uri, this.metadata.get(uri) ?? { name: "Certificate", description: "On-chain certificate (metadata not provided)." });
    this.events.unshift({ kind: "CertificateMinted", ts, tokenId, org: org.wallet, student, uri, expiry });
    return demoTx([{ event: "CertificateMinted", tokenId, org: org.wallet, student, uri, expiry }]);
  }

  async bulkMintCertificates(students: string[], uris: string[], expiries: number[]) {
    const org = this.requireApproved(demoSession.account);
    if (students.length !== uris.length || students.length !== expiries.length)
      throw demoError("ArrayLengthMismatch");

    for (const s of students) {
      if (!s || s === "0x0000000000000000000000000000000000000000") throw demoError("ZeroAddress");
    }

    const logs: Record<string, unknown>[] = [];
    const ts = Math.floor(Date.now() / 1000);
    for (let i = 0; i < students.length; i++) {
      const student = students[i] ?? "";
      const uri = uris[i] ?? "";
      const expiry = expiries[i] ?? 0;
      if (!student || student === "0x0000000000000000000000000000000000000000") throw demoError("ZeroAddress");
      const tokenId = this.nextTokenId++;
      this.tokens.set(tokenId, { tokenId, org: org.wallet, student, uri, revoked: false, expiry, issuedAt: ts });
      this.studentTokens.set(student, [...(this.studentTokens.get(student) ?? []), tokenId]);
      this.orgTokens.set(org.wallet, [...(this.orgTokens.get(org.wallet) ?? []), tokenId]);
      this.metadata.set(uri, this.metadata.get(uri) ?? { name: "Certificate" });
      const log = { event: "CertificateMinted", tokenId, org: org.wallet, student, uri, expiry };
      logs.push(log);
      this.events.unshift({ kind: "CertificateMinted", ts, tokenId, org: org.wallet, student, uri, expiry });
    }
    // simulate some mining time
    await new Promise((r) => setTimeout(r, 400 + students.length * 10));
    return demoTx(logs);
  }

  async mintWithSignature(student: string, uri: string, expiry: number, nonce: string, signature: string) {
    if (!student || student === "0x0000000000000000000000000000000000000000") throw demoError("ZeroAddress");
    if (this.usedSignatures.has(nonce)) throw demoError("SignatureAlreadyUsed");
    // In demo mode vouchers carry the signer address directly.
    const signer = signature.startsWith("demo-sig-")
      ? "0x" + signature.slice("demo-sig-".length, "demo-sig-".length + 40)
      : null;
    if (!signer) throw demoError("InvalidSignature");
    const org = this.orgs.get(signer);
    if (!org || org.status !== 2) throw demoError("InvalidSignature");
    this.usedSignatures.add(nonce);
    const tokenId = this.nextTokenId++;
    const ts = Math.floor(Date.now() / 1000);
    this.tokens.set(tokenId, { tokenId, org: signer, student, uri, revoked: false, expiry, issuedAt: ts });
    this.studentTokens.set(student, [...(this.studentTokens.get(student) ?? []), tokenId]);
    this.orgTokens.set(signer, [...(this.orgTokens.get(signer) ?? []), tokenId]);
    this.metadata.set(uri, this.metadata.get(uri) ?? { name: "Certificate" });
    this.events.unshift({ kind: "CertificateMinted", ts, tokenId, org: signer, student, uri, expiry });
    return demoTx([{ event: "CertificateMinted", tokenId, org: signer, student, uri, expiry }]);
  }

  async revokeCertificate(tokenId: number) {
    const caller = demoSession.account;
    const t = this.tokens.get(tokenId);
    if (!t) throw demoError("TokenDoesNotExist");
    if (t.revoked) throw demoError("AlreadyRevoked");
    const allowed =
      caller && (caller.toLowerCase() === t.org.toLowerCase() || caller.toLowerCase() === this.nftOwner.toLowerCase());
    if (!allowed) throw demoError("NotApprovedOrg");
    t.revoked = true;
    const ts = Math.floor(Date.now() / 1000);
    this.events.unshift({ kind: "CertificateRevoked", ts, tokenId, by: caller! });
    return demoTx([{ event: "CertificateRevoked", tokenId, by: caller }]);
  }

  async reinstateCertificate(tokenId: number) {
    this.requireOwner(demoSession.account, "nft");
    const t = this.tokens.get(tokenId);
    if (!t) throw demoError("TokenDoesNotExist");
    if (!t.revoked) throw demoError("NotRevoked");
    t.revoked = false;
    const ts = Math.floor(Date.now() / 1000);
    this.events.unshift({ kind: "CertificateReinstated", ts, tokenId, by: this.nftOwner });
    return demoTx([{ event: "CertificateReinstated", tokenId }]);
  }

  async setRegistry(newRegistry: string) {
    this.requireOwner(demoSession.account, "nft");
    this.registryAddress = newRegistry;
    return demoTx([{ event: "RegistryUpdated", newRegistry }]);
  }

  getEvents(): DemoEvent[] {
    return this.events;
  }

  getMetadata(uri: string): CertMetadata | null {
    return this.metadata.get(uri) ?? null;
  }

  /** used by the demo IPFS shim */
  storeMetadata(uri: string, meta: CertMetadata) {
    this.metadata.set(uri, meta);
  }

  registerDemoUri(): string {
    return `demo://upload/${this.metadata.size + 1}`;
  }

  demoVoucherSignature(signer: string): string {
    return `demo-sig-${signer.slice(2)}-${Date.now()}`;
  }
}

let chain: DemoChain | null = null;

export function getDemoChain(): DemoChain {
  if (!chain) {
    chain = new DemoChain();
    chain.seed();
  }
  return chain;
}
