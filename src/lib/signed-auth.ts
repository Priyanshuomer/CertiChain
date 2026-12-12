
import { ethers } from "ethers";

// Wallet signature must be no older than 5 minutes.
export const LOGIN_MAX_AGE_MS = 5 * 60_000;

// Session remains valid for 8 hours.
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export type AuthAction =
  | "apply"
  | "my-application"
  | "admin-list"
  | "admin-review";

export interface SignedAuth {
  wallet: string;
  timestamp: number;
  signature: string;
}

/**
 * Message signed by the wallet to establish a session.
 */
export const loginMessage = (
  wallet: string,
  timestamp: number
): string =>
  `CertiChain Login\nWallet: ${wallet.toLowerCase()}\nTimestamp: ${timestamp}`;

/**
 * Canonical JSON representation for deterministic hashing.
 */
function canonical(v: unknown): string {
  if (Array.isArray(v)) {
    return `[${v.map(canonical).join(",")}]`;
  }

  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;

    return `{${Object.keys(o)
      .sort()
      .map(
        (k) =>
          `${JSON.stringify(k)}:${canonical(o[k])}`
      )
      .join(",")}}`;
  }

  return JSON.stringify(v) ?? "null";
}

export const payloadHash = (v: unknown): string =>
  ethers.keccak256(ethers.toUtf8Bytes(canonical(v)));

export const actionMessage = (
  action: AuthAction,
  wallet: string,
  timestamp: number,
  hash: string
): string =>
  `CertiChain\nAction: ${action}\nWallet: ${wallet.toLowerCase()}\nTimestamp: ${timestamp}\nPayload: ${hash}`;
