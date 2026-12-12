import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ethers } from "ethers";
import { ArrowLeft, Download, FileUp, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { ConfettiBurst } from "@/components/certi/ConfettiBurst";
import { QRCodeCard } from "@/components/certi/QRCodeCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWallet } from "@/hooks/use-wallet";
import { CONFIG, verifyUrl } from "@/config/contracts";
import { parseMintedFromReceipt, writeBulkMintCertificates, writeMintCertificate } from "@/lib/chain";
import {
  bulkTemplateCsv, chunkBulkItems, parseBulkCsv, resultsCsv, rowExpiry, validRows,
  type BulkResult, type BulkRow, type RowError,
} from "@/lib/bulk";
import { buildMetadata } from "@/lib/ipfs";
import { decodeError } from "@/lib/errors";
import { dateToUnix, downloadFile, shortAddress } from "@/lib/format";
import { PortalPage } from "./Guards";
import { Field, PageTitle, resolveMetadataUri, useIssuerName, type TxLike } from "./shared";

const today = () => new Date().toISOString().slice(0, 10);
const asReceipt = (r: unknown) => (r ?? null) as Record<string, unknown> | null;

export function MintPage({ bulk }: { bulk: boolean }) {
  return (
    <PortalPage wide>
      <PageTitle
        eyebrow={bulk ? "Bulk issuance" : "Single issuance"}
        title={bulk ? "Issue from CSV" : "Issue a certificate"}
        text={
          bulk
            ? `Upload a CSV, review each row, then issue valid recipients in batches of ${CONFIG.bulkChunkSize}.`
            : "Prepare credential metadata and mint a non-transferable certificate to its recipient."
        }
        action={<Link to="/org"><Button variant="outline" className="gap-2"><ArrowLeft className="size-4" />Dashboard</Button></Link>}
      />
      {bulk ? <BulkMint /> : <SingleMint />}
    </PortalPage>
  );
}

function SingleMint() {
  const { address } = useWallet();
  const qc = useQueryClient();
  const issuerName = useIssuerName();
  const [student, setStudent] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [course, setCourse] = useState("");
  const [grade, setGrade] = useState("");
  const [expiry, setExpiry] = useState("");
  const [uri, setUri] = useState("");
  const [busy, setBusy] = useState(false);
  const [tokenId, setTokenId] = useState<number | null>(null);
  const [confetti, setConfetti] = useState(0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const to = student.trim();
    if (!ethers.isAddress(to)) return void toast.error("Enter a valid recipient wallet address.");
    if (!uri.trim() && !title.trim()) return void toast.error("Enter a certificate title (or an existing metadata URI).");
    if (expiry && dateToUnix(expiry) * 1000 <= Date.now()) return void toast.error("Expiry must be in the future.");

    setBusy(true);
    setTokenId(null);
    const toastId = toast.loading("Preparing metadata…");
    try {
      const metaUri =
        uri.trim() ||
        (await resolveMetadataUri(
          buildMetadata({
            title: title.trim(),
            studentName: name.trim(),
            course: course.trim(),
            grade: grade.trim(),
            issuerName,
            issueDate: today(),
          })
        ));
      toast.loading("Confirm in your wallet…", { id: toastId });
      const tx = (await writeMintCertificate(to, metaUri, expiry ? dateToUnix(expiry) : 0)) as TxLike;
      toast.loading("Transaction pending…", { id: toastId });
      const receipt = await tx.wait?.();
      const minted = parseMintedFromReceipt(asReceipt(receipt))[0];
      setTokenId(minted?.tokenId ?? null);
      setConfetti((c) => c + 1);
      toast.success(minted ? `Certificate #${minted.tokenId} issued` : "Certificate issued", { id: toastId });
      if (!minted) toast.message("Issued on-chain, but the token ID couldn't be read. Check Issued certificates.");
      await qc.invalidateQueries({ queryKey: ["org-certificates"] });
    } catch (error) {
      toast.error(decodeError(error).message, { id: toastId });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="max-w-3xl space-y-5">
      <ConfettiBurst trigger={confetti} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Recipient wallet" value={student} setValue={setStudent} placeholder="0x…" required />
        <Field label="Recipient name" value={name} setValue={setName} />
        <Field label="Certificate title" value={title} setValue={setTitle} required={!uri.trim()} />
        <Field label="Course / programme" value={course} setValue={setCourse} />
        <Field label="Grade" value={grade} setValue={setGrade} />
        <Field label="Expiry date (optional)" value={expiry} setValue={setExpiry} type="date" />
        <div className="sm:col-span-2">
          <Field label="Existing metadata URI (optional)" value={uri} setValue={setUri} placeholder="ipfs://…" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy || !address} className="gap-2">
          <Plus className="size-4" />{busy ? "Working…" : "Mint certificate"}
        </Button>
        <span className="text-xs text-muted-foreground">Without a Pinata key, metadata is stored on-chain as a data URI (more gas).</span>
      </div>
      {tokenId !== null ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <p className="text-sm font-semibold text-success">Certificate issued</p>
              <p className="mt-1 font-mono text-lg">Token #{tokenId}</p>
              <Link to="/org/certificates/$tokenId" params={{ tokenId: String(tokenId) }} className="text-sm text-primary underline">View certificate</Link>
            </div>
            <QRCodeCard value={verifyUrl(tokenId)} label="Public verification" downloadName={`certificate-${tokenId}`} />
          </CardContent>
        </Card>
      ) : null}
    </form>
  );
}

type RowResult = BulkResult & { rowIndex: number };

function BulkMint() {
  const qc = useQueryClient();
  const issuerName = useIssuerName();
  const [csv, setCsv] = useState<{ rows: BulkRow[]; errors: RowError[] } | null>(null);
  const [fileError, setFileError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [results, setResults] = useState<RowResult[]>([]);

  const valid = csv ? validRows(csv.rows, csv.errors) : [];
  const statusOf = (row: BulkRow) => results.find((r) => r.rowIndex === row.index)?.status;
  const remaining = valid.filter((r) => statusOf(r) !== "minted");
  const failedCount = valid.filter((r) => statusOf(r) === "failed").length;
  const mintedCount = results.filter((r) => r.status === "minted").length;

  const onFile = async (file: File) => {
    setResults([]);
    setFileError("");
    if (file.size > 1_000_000) return void setFileError("File is too large (max 1 MB).");
    const parsed = parseBulkCsv(await file.text());
    if (!parsed.rows.length) return void setFileError("No data rows found.");
    if (parsed.rows.length > 2000) return void setFileError("Too many rows (max 2000 per file).");
    setCsv(parsed);
  };

  const run = async (rows: BulkRow[]) => {
    if (!rows.length) return;
    setBusy(true);
    const chunks = chunkBulkItems(rows, CONFIG.bulkChunkSize);
    let minted = 0;
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (!chunk) continue;
      let fresh: RowResult[];
      try {
        setProgress(`Preparing batch ${i + 1} of ${chunks.length}…`);
        const uris = await Promise.all(
          chunk.map((row) =>
            resolveMetadataUri(
              buildMetadata({
                title: row.title,
                studentName: row.name,
                course: row.course,
                grade: row.grade,
                issuerName,
                issueDate: row.issueDate || today(),
              })
            )
          )
        );
        setProgress(`Confirm batch ${i + 1} of ${chunks.length} in your wallet…`);
        const tx = (await writeBulkMintCertificates(chunk.map((r) => r.studentAddress), uris, chunk.map(rowExpiry))) as TxLike;
        setProgress(`Batch ${i + 1} of ${chunks.length} pending…`);
        const receipt = await tx.wait?.();
        const events = parseMintedFromReceipt(asReceipt(receipt));
        // The batch is one atomic transaction: if it confirmed, every row minted.
        // Events only tell us the token IDs.
        fresh = chunk.map((row, pos) => ({
          rowIndex: row.index, name: row.name, title: row.title, student: row.studentAddress,
          tokenId: events[pos]?.tokenId ?? null, status: "minted" as const,
        }));
        minted += chunk.length;
      } catch (error) {
        const message = decodeError(error).message;
        fresh = chunk.map((row) => ({
          rowIndex: row.index, name: row.name, title: row.title, student: row.studentAddress,
          tokenId: null, status: "failed" as const, error: message,
        }));
      }
      setResults((prev) =>
        [...prev.filter((r) => !fresh.some((f) => f.rowIndex === r.rowIndex)), ...fresh].sort((a, b) => a.rowIndex - b.rowIndex)
      );
    }
    setProgress("Done");
    setBusy(false);
    await qc.invalidateQueries({ queryKey: ["org-certificates"] });
    toast[minted ? "success" : "error"](`${minted} certificate(s) issued`);
  };

  return (
    <div className="max-w-5xl space-y-6">
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Recipient CSV</h2>
              <p className="mt-1 text-sm text-muted-foreground">Columns: studentAddress, name, title, course, grade, issueDate, expiryDate</p>
            </div>
            <Button variant="outline" className="gap-2" onClick={() => downloadFile("certichain-bulk-template.csv", bulkTemplateCsv(), "text/csv")}>
              <Download className="size-4" />Template
            </Button>
          </div>
          <Label htmlFor="bulk-csv" className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-border p-8 text-center">
            <Upload className="size-6 text-primary" />Choose a CSV file
            <Input
              id="bulk-csv"
              type="file"
              accept=".csv,text/csv"
              className="max-w-xs"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onFile(file);
                e.target.value = "";
              }}
            />
          </Label>
          {fileError ? <p role="alert" className="text-sm text-danger">{fileError}</p> : null}
        </CardContent>
      </Card>

      {csv ? (
        <>
          <div className="flex flex-wrap gap-4 text-sm">
            <span className="text-success">{valid.length} valid</span>
            <span className="text-danger">{csv.errors.length} issue(s)</span>
            {mintedCount ? <span className="text-muted-foreground">{mintedCount} already issued</span> : null}
          </div>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-xs">
                <tr>{["Row", "Recipient", "Name", "Certificate", "Expiry", "Status"].map((l) => <th key={l} className="p-3">{l}</th>)}</tr>
              </thead>
              <tbody>
                {csv.rows.slice(0, 200).map((row) => {
                  const errs = csv.errors.filter((e) => e.row === row.index);
                  const st = statusOf(row);
                  return (
                    <tr key={row.index} className="border-t border-border">
                      <td className="p-3">{row.index}</td>
                      <td className="p-3 font-mono text-xs">{shortAddress(row.studentAddress)}</td>
                      <td className="p-3">{row.name || "—"}</td>
                      <td className="p-3">{row.title}</td>
                      <td className="p-3">{row.expiryDate || "No expiry"}</td>
                      <td className="p-3 text-xs">
                        {errs.length ? <span className="text-danger">{errs.map((e) => `${e.field}: ${e.message}`).join("; ")}</span>
                          : st === "minted" ? <span className="text-success">Issued</span>
                          : st === "failed" ? <span className="text-danger">Failed</span>
                          : <span className="text-success">Ready</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {csv.rows.length > 200 ? <p className="text-xs text-muted-foreground">Showing the first 200 of {csv.rows.length} rows. All valid rows will be issued.</p> : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={busy || !remaining.length} onClick={() => void run(remaining)} className="gap-2">
              <FileUp className="size-4" />
              {busy ? "Issuing…" : mintedCount ? `Issue remaining (${remaining.length})` : `Issue ${remaining.length} valid row(s)`}
            </Button>
            {failedCount && !busy ? <span className="text-sm text-danger">{failedCount} failed. Press the button to retry them.</span> : null}
            {progress ? <p className="text-sm text-muted-foreground">{progress}</p> : null}
          </div>
        </>
      ) : null}

      {results.length > 0 ? (
        <Card>
          <CardContent className="p-5">
            <div className="flex flex-wrap justify-between gap-3">
              <h2 className="font-semibold">Issuance results</h2>
              <Button variant="outline" className="gap-2" onClick={() => downloadFile("certichain-results.csv", resultsCsv(results), "text/csv")}>
                <Download className="size-4" />Download results CSV
              </Button>
            </div>
            <div className="mt-4 space-y-2">
              {results.map((r) => (
                <div key={r.rowIndex} className="flex flex-wrap justify-between gap-2 border-t border-border py-2 text-sm">
                  <span>{r.name || shortAddress(r.student)} · {r.title}</span>
                  <span className={r.status === "minted" ? "text-success" : "text-danger"}>
                    {r.status === "minted" ? (r.tokenId !== null ? `Certificate #${r.tokenId}` : "Issued") : r.error}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}