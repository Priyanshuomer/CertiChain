import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ethers } from "ethers";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge, type BadgeStatus } from "@/components/certi/StatusBadge";
import { TxButton } from "@/components/certi/TxButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { fetchOrgStatus, parseMintedFromReceipt } from "@/lib/chain";
import { buildMetadata } from "@/lib/ipfs";
import { decodeError } from "@/lib/errors";
import { copyText, dateToUnix, downloadFile } from "@/lib/format";
import { createVoucher, recoverVoucherSigner, redeemVoucher, voucherProblem, type MintVoucher } from "@/lib/voucher";
import { PortalPage } from "./Guards";
import { Field, PageTitle, resolveMetadataUri, useIssuerName } from "./shared";

const ORG_BADGE: BadgeStatus[] = ["unregistered", "pending", "approved", "blocked"];

export function SignaturePage() {
  return (
    <PortalPage>
      <PageTitle eyebrow="Gasless issuance" title="Signed vouchers" text="Sign a certificate off-chain, then anyone can submit it once. The certificate is credited to the signing organisation." />
      <Tabs defaultValue="create">
        <TabsList className="mb-6"><TabsTrigger value="create">Create voucher</TabsTrigger><TabsTrigger value="redeem">Redeem voucher</TabsTrigger></TabsList>
        <TabsContent value="create"><CreateTab /></TabsContent>
        <TabsContent value="redeem"><RedeemTab /></TabsContent>
      </Tabs>
    </PortalPage>
  );
}

function CreateTab() {
  const issuerName = useIssuerName();
  const [student, setStudent] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [course, setCourse] = useState("");
  const [grade, setGrade] = useState("");
  const [expiry, setExpiry] = useState("");
  const [uri, setUri] = useState("");
  const [busy, setBusy] = useState(false);
  const [voucher, setVoucher] = useState("");

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const to = student.trim();
    if (!ethers.isAddress(to)) return void toast.error("Enter a valid student wallet address.");
    if (!uri.trim() && !title.trim()) return void toast.error("Enter a title (or an existing metadata URI).");
    if (expiry && dateToUnix(expiry) * 1000 <= Date.now()) return void toast.error("Expiry must be in the future.");
    setBusy(true);
    try {
      const metaUri =
        uri.trim() ||
        (await resolveMetadataUri(
          buildMetadata({ title: title.trim(), studentName: name.trim(), course: course.trim(), grade: grade.trim(), issuerName, issueDate: new Date().toISOString().slice(0, 10) })
        ));
      const v = await createVoucher({ student: to, uri: metaUri, expiry: expiry ? dateToUnix(expiry) : 0 });
      setVoucher(JSON.stringify(v, null, 2));
      toast.success("Voucher signed");
    } catch (error) {
      toast.error(decodeError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="p-5">
        <form onSubmit={(e) => void create(e)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Student wallet" value={student} setValue={setStudent} placeholder="0x…" required />
            <Field label="Recipient name" value={name} setValue={setName} />
            <Field label="Certificate title" value={title} setValue={setTitle} required={!uri.trim()} />
            <Field label="Course / programme" value={course} setValue={setCourse} />
            <Field label="Grade" value={grade} setValue={setGrade} />
            <Field label="Expiry date (optional)" value={expiry} setValue={setExpiry} type="date" />
            <div className="sm:col-span-2"><Field label="Existing metadata URI (optional)" value={uri} setValue={setUri} placeholder="ipfs://…" /></div>
          </div>
          <Button type="submit" disabled={busy} className="gap-2"><ShieldCheck className="size-4" />{busy ? "Signing…" : "Sign voucher"}</Button>
        </form>
        {voucher ? (
          <div className="mt-6 space-y-3">
            <p className="rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-xs text-warning">
              Anyone holding this voucher can redeem it once. Keep it private until it's redeemed.
            </p>
            <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-muted p-3 text-xs">{voucher}</pre>
            <div className="flex gap-2">
              <Button variant="outline" onClick={async () => { if (await copyText(voucher)) toast.success("Voucher copied"); }}>Copy JSON</Button>
              <Button variant="outline" onClick={() => downloadFile("certichain-voucher.json", voucher, "application/json")}>Download JSON</Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function parseVoucher(text: string): { voucher: MintVoucher } | { error: string } | null {
  if (!text.trim()) return null;
  try {
    const v = JSON.parse(text) as Partial<MintVoucher>;
    if (!v.student || !ethers.isAddress(v.student)) return { error: "Invalid student address." };
    if (typeof v.uri !== "string" || !v.uri) return { error: "Missing metadata URI." };
    if (typeof v.expiry !== "number" || v.expiry < 0) return { error: "Invalid expiry." };
    if (typeof v.nonce !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(v.nonce)) return { error: "Invalid nonce." };
    if (typeof v.signature !== "string" || !v.signature) return { error: "Missing signature." };
    return {
      voucher: {
        student: v.student, uri: v.uri, expiry: v.expiry, nonce: v.nonce, signature: v.signature,
        nftAddress: v.nftAddress ?? "", chainId: Number(v.chainId ?? 0), signer: v.signer ?? "",
      },
    };
  } catch {
    return { error: "That isn't valid JSON." };
  }
}

function RedeemTab() {
  const [text, setText] = useState("");
  const [tokenId, setTokenId] = useState<number | null>(null);
  const parsed = useMemo(() => parseVoucher(text), [text]);
  const voucher = parsed && "voucher" in parsed ? parsed.voucher : null;
  const signer = voucher ? recoverVoucherSigner(voucher) : null;
  const status = useQuery({ queryKey: ["voucher-signer", signer], enabled: !!signer, queryFn: () => fetchOrgStatus(signer ?? "") });
  const problem = voucher ? voucherProblem(voucher) : null;
  const signerOk = status.data === 2;

  const reason = !voucher ? "Paste a valid voucher first." : problem ?? (!signer ? "The signature doesn't match this voucher." : status.isLoading ? "Checking the signer…" : !signerOk ? "The signer is not an approved organisation." : undefined);

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div>
          <Label htmlFor="voucher-json">Voucher JSON</Label>
          <Textarea id="voucher-json" className="mt-2 min-h-40 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder='{"student":"0x…","uri":"ipfs://…","expiry":0,"nonce":"0x…","signature":"0x…"}' />
          <input
            type="file"
            accept=".json,application/json"
            aria-label="Upload voucher file"
            className="mt-2 text-xs"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then(setText); }}
          />
        </div>
        {parsed && "error" in parsed ? <p role="alert" className="text-sm text-danger">{parsed.error}</p> : null}
        {voucher ? (
          <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
            <p>Student: <span className="font-mono text-xs">{voucher.student}</span></p>
            <p className="flex items-center gap-2">Signed by: <span className="font-mono text-xs">{signer ?? "unrecognised signature"}</span>
              {status.data !== undefined ? <StatusBadge size="sm" status={ORG_BADGE[status.data] ?? "unregistered"} /> : null}</p>
            {voucher.expiry && voucher.expiry * 1000 < Date.now() ? <p className="text-xs text-warning">This certificate's expiry is already in the past.</p> : null}
            {problem ? <p className="text-xs text-danger">{problem}</p> : null}
          </div>
        ) : null}
        <TxButton
          disabledReason={reason}
          action={() => redeemVoucher(voucher as MintVoucher)}
          success="Voucher redeemed"
          onSuccess={(receipt) => setTokenId(parseMintedFromReceipt(receipt)[0]?.tokenId ?? null)}
        >
          Redeem voucher
        </TxButton>
        {tokenId !== null ? <p className="text-sm font-semibold text-success">Certificate #{tokenId} issued.</p> : null}
        <p className="text-xs text-muted-foreground">Each voucher works once. Anyone with a wallet can submit it, and the signing organisation is recorded as the issuer.</p>
      </CardContent>
    </Card>
  );
}