import { createServerFn } from "@tanstack/react-start";
import { ethers } from "ethers";
import { z } from "zod";
import { CONFIG } from "@/config/contracts";
import { REGISTRY_ABI } from "@/abi";

const MAX_JSON = 20_000;
const MAX_IMAGE_BYTES = 2_000_000;
const MAX_AGE_MS = 5 * 60_000;

export const uploadMessage = (ts: number) => `CertiChain IPFS upload ${ts}`;

const auth = { timestamp: z.number(), signature: z.string().max(200) };
const metaSchema = z.object({ ...auth, meta: z.record(z.unknown()) });
const imageSchema = z.object({
  ...auth,
  name: z.string().max(100),
  mime: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]),
  base64: z.string().max(Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 16),
});

function jwt(): string {
  const t = process.env["PINATA_JWT"];
  if (!t) throw new Error("IPFS upload is not configured.");
  return t;
}

async function authorize({ timestamp, signature }: { timestamp: number; signature: string }) {
  if (Math.abs(Date.now() - timestamp) > MAX_AGE_MS) throw new Error("Upload request expired. Try again.");
  let signer: string;
  try {
    signer = ethers.verifyMessage(uploadMessage(timestamp), signature);
  } catch {
    throw new Error("Invalid signature.");
  }
  const provider = new ethers.JsonRpcProvider(CONFIG.rpcUrl, CONFIG.chainId, { staticNetwork: true });
  const registry = new ethers.Contract(CONFIG.registryAddress, REGISTRY_ABI, provider);
  if (!(await registry["isApprovedOrg"]!(signer))) throw new Error("Only approved organisations can upload.");
}

export const ipfsConfigured = createServerFn({ method: "GET" }).handler(async () =>
  Boolean(process.env["PINATA_JWT"])
);

export const pinMetadata = createServerFn({ method: "POST" })
  .validator((d: unknown) => metaSchema.parse(d))
  .handler(async ({ data }) => {
    const token = jwt();
    console.log("Pinata configured:", Boolean(process.env["PINATA_JWT"]));
    if (JSON.stringify(data.meta).length > MAX_JSON) throw new Error("Metadata is too large.");
    await authorize(data);
    const res = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        pinataContent: data.meta,
        pinataMetadata: { name: `${String(data.meta["name"] ?? "certificate").slice(0, 80)}.json` },
      }),
    });
    console.log(res);
    if (!res.ok) throw new Error(`IPFS upload failed (${res.status}).`);
    const json = (await res.json()) as { IpfsHash: string };
    return `ipfs://${json.IpfsHash}`;
  });

export const pinImage = createServerFn({ method: "POST" })
  .validator((d: unknown) => imageSchema.parse(d))
  .handler(async ({ data }) => {
    const token = jwt();
    const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
    if (bytes.length > MAX_IMAGE_BYTES) throw new Error("Image is too large (max 2 MB).");
    await authorize(data);
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: data.mime }), data.name);
    const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    if (!res.ok) throw new Error(`Image upload failed (${res.status}).`);
    const json = (await res.json()) as { IpfsHash: string };
    return `ipfs://${json.IpfsHash}`;
  });
