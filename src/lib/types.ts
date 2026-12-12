export type CertificateStatus = "valid" | "revoked" | "expired" | "notfound";

export interface ChainEvent {
  kind:
    | "OrgRegistered"
    | "OrgApproved"
    | "OrgBlocked"
    | "OrgWalletUpdated"
    | "CertificateMinted"
    | "CertificateRevoked"
    | "CertificateReinstated";
  ts: number;
  txHash?: string;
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

export interface OrgRecordInfo {
  wallet: string;
  status: number;
  orgCode: string;
  registeredAt: number;
  updatedAt: number;
  name: string | null;
}


export const ORG_STATUS = {
  Unregistered: 0,
  Pending: 1,
  Approved: 2,
  Blocked: 3,
} as const;

export const ORG_STATUS_LABEL: Record<number, string> = {
  0: "Unregistered",
  1: "Pending",
  2: "Approved",
  3: "Blocked",
};

export interface CertMetadata {
  name?: string;
  description?: string;
  image?: string;
  student_name?: string;
  issuer_name?: string;
  course?: string;
  grade?: string;
  issue_date?: string;
  attributes?: { trait_type: string; value: string }[];
}

export interface CertificateInfo {
  tokenId: number;
  org: string;
  student: string;
  uri: string;
  revoked: boolean;
  expiry: number; // 0 = no expiry
  status: CertificateStatus;
  issuerStatus: 0 | 1 | 2 | 3;
  mintedAt: number | null; // block timestamp, when known
}
