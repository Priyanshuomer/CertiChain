/**
 * Friendly error decoding: maps contract custom errors and wallet
 * rejections to human-readable messages, with technical details kept
 * available behind a "Details" expander.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
const FRIENDLY: Record<string, string> = {
  Unauthorized: "Only the contract owner can perform this action.", 
  SoulboundTransferBlocked: "Certificates are non-transferable.",
  TokenDoesNotExist: "This certificate does not exist.",
  AlreadyRevoked: "This certificate is already revoked.",
  NotRevoked: "This certificate is not revoked.",
  InvalidSignature: "Signer is not an approved organisation.",
  SignatureAlreadyUsed: "This signature was already used.",
  ArrayLengthMismatch: "Rows are incomplete.",
  ZeroAddress: "A valid wallet address is required.",
  ZeroOrgCode: "An organisation code is required.",
  OrgAlreadyRegistered: "This wallet is already registered.",
  OrgCodeAlreadyTaken: "This organisation code is already taken.",
  OrgNotFound: "Organisation not found.",
  OrgAlreadyApproved: "This organisation is already approved.",
  OrgAlreadyBlocked: "This organisation is already blocked.",
  OrgNotApprovable: "Only pending or blocked organisations can be approved.",
  OrgNotBlockable: "Only approved organisations can be blocked.",
  NewWalletAlreadyRegistered: "The new wallet is already registered.",
  OwnableUnauthorizedAccount: "Only the contract owner can perform this action.",
  NotApprovedOrg: "This wallet isn't authorised for that action (approved organisation, or the issuing organisation, is required).",
};

export interface DecodedError {
  message: string;
  details?: string;
}

function errText(e: unknown): string | undefined {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return undefined;
}

function decoded(message: string, details?: string): DecodedError {
  return details ? { message, details } : { message };
}

export function decodeError(err: unknown): DecodedError {
  const anyErr = err as any;

  // Demo-mode errors carry their own name
  const demoName = anyErr?.errorName as string | undefined;
  if (demoName && FRIENDLY[demoName]) {
    return decoded(FRIENDLY[demoName], errText(err));
  }

  // User rejected the transaction in the wallet
  const code = anyErr?.code ?? anyErr?.info?.code;
  if (code === 4001 || code === "ACTION_REJECTED") {
    return decoded("Transaction cancelled.");
  }

  if (code === "INSUFFICIENT_FUNDS") return decoded("Not enough ETH to pay for gas.");
  const revertName = anyErr?.revert?.name as string | undefined;
  if (revertName && FRIENDLY[revertName]) return decoded(FRIENDLY[revertName]!, errText(err));

  // Try to surface a nested revert payload (ethers v6 wraps it)
  const revertData = anyErr?.data ?? anyErr?.info?.error?.data ?? anyErr?.info?.error?.info?.data;
  const short = (anyErr?.shortMessage as string | undefined) ?? errText(err);
  const details = errText(err);

  if (typeof short === "string") {
    const name = Object.keys(FRIENDLY).find((k) => short.includes(k));
    if (name) return decoded(FRIENDLY[name]!, details);
    // never leak raw hex
    if (revertData || /0x[0-9a-f]{8,}/i.test(short)) {
      return decoded("The transaction was rejected by the contract.", details);
    }
    return decoded(short, details);
  }
  return decoded("Something went wrong. Please try again.", details);
}
