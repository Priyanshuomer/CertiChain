/**
 * IPFS upload through the server (the Pinata JWT never reaches the browser).
 * Without PINATA_JWT on the server, the UI falls back to a data: URI. In demo
 * mode a mock uploader stores metadata in memory.
 */
import { CONFIG } from "@/config/contracts";
import { isDemoMode, demo, getSigner } from "./chain";
import { ipfsConfigured, pinImage, pinMetadata, uploadMessage } from "./upload";
import type { CertMetadata } from "./types";

export interface BuildMetaInput {
  title: string;
  description?: string;
  studentName?: string;
  issuerName?: string;
  course?: string;
  grade?: string;
  issueDate?: string;
  imageDataUrl?: string; // already-uploaded image CID or data URI
  extraAttributes?: { trait_type: string; value: string }[];
}

export function buildMetadata(input: BuildMetaInput): CertMetadata {
  const attributes: { trait_type: string; value: string }[] = [];
  if (input.course) attributes.push({ trait_type: "Course", value: input.course });
  if (input.grade) attributes.push({ trait_type: "Grade", value: input.grade });
  if (input.issuerName) attributes.push({ trait_type: "Issuer", value: input.issuerName });
  attributes.push({ trait_type: "Soulbound", value: "Yes" });
  if (input.extraAttributes) attributes.push(...input.extraAttributes);
  return {
    name: input.title,
    description:
      input.description ??
      `${input.studentName ?? "The recipient"} has successfully completed ${input.title}. This credential is recorded on-chain and is non-transferable.`,
    ...(input.imageDataUrl ? { image: input.imageDataUrl } : {}),
    ...(input.studentName ? { student_name: input.studentName } : {}),
    ...(input.issuerName ? { issuer_name: input.issuerName } : {}),
    ...(input.course ? { course: input.course } : {}),
    ...(input.grade ? { grade: input.grade } : {}),
    ...(input.issueDate ? { issue_date: input.issueDate } : {}),
    attributes,
  };
}

const NOT_CONFIGURED = "IPFS upload is not configured. Paste an existing ipfs:// URI instead.";

/** Proves the caller is the connected wallet; the server then checks it's an approved org. */
async function signUpload() {
  if (!(await ipfsConfigured())) throw new Error(NOT_CONFIGURED);
  const timestamp = Date.now();
  const signer = await getSigner();
  return { timestamp, signature: await signer.signMessage(uploadMessage(timestamp)) };
}

export async function uploadMetadata(meta: CertMetadata): Promise<string> {
  if (isDemoMode()) {
    await new Promise((r) => setTimeout(r, 350));
    const uri = demo().registerDemoUri();
    demo().storeMetadata(uri, meta);
    return uri;
  }
  return pinMetadata({ data: { ...(await signUpload()), meta: meta as Record<string, unknown> } });
}

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

export async function uploadImage(file: File): Promise<string> {
  if (isDemoMode()) {
    await new Promise((r) => setTimeout(r, 350));
    return `demo://image/${file.name}`;
  }
  const mime = IMAGE_TYPES.find((t) => t === file.type);
  if (!mime) throw new Error("Use a PNG, JPEG, WebP or GIF image.");
  if (file.size > 2_000_000) throw new Error("Image is too large (max 2 MB).");
  const auth = await signUpload();
  let bin = "";
  new Uint8Array(await file.arrayBuffer()).forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return pinImage({ data: { ...auth, name: file.name.slice(0, 100), mime, base64: btoa(bin) } });
}

export const ipfsToHttp = (uri?: string): string | null => {
  if (!uri) return null;
  if (uri.startsWith("http")) return uri;
  const m = uri.match(/^(?:ipfs:\/\/|https?:\/\/[^/]+\/ipfs\/)?(ipfs\/)?([A-Za-z0-9_-]+(?:\/.+)?)/);
  if (!m || uri.startsWith("demo://")) return null;
  return `${CONFIG.ipfsGateway}${m[2]}`;
};