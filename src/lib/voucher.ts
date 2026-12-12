/**
 * Signed mint vouchers for gasless issuance (section 7c of the spec).
 * hash = keccak256(abi.encodePacked(student, uri, expiry, nonce, nftAddress)),
 * signed EIP-191 personal_sign by the approved org wallet.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { ethers } from "ethers";
import { CONFIG } from "@/config/contracts";
import { demoSession } from "./demo";
import { isDemoMode, demo, getSigner, getSignerNFT } from "./chain";

export interface MintVoucher {
  student: string;
  uri: string;
  expiry: number;
  nonce: string;
  signature: string;
  nftAddress: string;
  chainId: number;
  signer: string;
}

export function voucherHash(
  v: Pick<MintVoucher, "student" | "uri" | "expiry" | "nonce">
): string {
  return ethers.keccak256(
    ethers.solidityPacked(
      ["address", "string", "uint256", "bytes32", "address"],
      [v.student, v.uri, v.expiry, v.nonce, CONFIG.nftAddress]
    )
  );
}

export async function createVoucher(input: {
  student: string;
  uri: string;
  expiry: number;
}): Promise<MintVoucher> {
  const nonce = ethers.hexlify(ethers.randomBytes(32));
  const base = { ...input, nonce };
  if (isDemoMode()) {
    const signer = demoSession.account ?? "";
    return {
      ...base,
      signature: demo().demoVoucherSignature(signer),
      nftAddress: CONFIG.nftAddress,
      chainId: CONFIG.chainId,
      signer,
    };
  }
  const signer = await getSigner();
  const signerAddress = await signer.getAddress();
  const signature = await signer.signMessage(ethers.getBytes(voucherHash(base)));
  return { ...base, signature, nftAddress: CONFIG.nftAddress, chainId: CONFIG.chainId, signer: signerAddress };
}

export function recoverVoucherSigner(v: MintVoucher): string | null {
  try {
    if (isDemoMode()) return v.signer || null;
    return ethers.verifyMessage(ethers.getBytes(voucherHash(v)), v.signature);
  } catch {
    return null;
  }
}




export function voucherProblem(v: MintVoucher): string | null {
  if (isDemoMode()) return null;
  if (v.chainId !== CONFIG.chainId) return `This voucher is for chain ${v.chainId}.`;
  if (v.nftAddress?.toLowerCase() !== CONFIG.nftAddress.toLowerCase())
    return "This voucher was signed for a different contract.";
  return null;
}

export async function redeemVoucher(v: MintVoucher) {
  const problem = voucherProblem(v);
  if (problem) throw new Error(problem);
  if (isDemoMode()) return demo().mintWithSignature(v.student, v.uri, v.expiry, v.nonce, v.signature);
  const nft = (await getSignerNFT()) as any;
  return nft.mintWithSignature(v.student, v.uri, v.expiry, v.nonce, v.signature);
}


