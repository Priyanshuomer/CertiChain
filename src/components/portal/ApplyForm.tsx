import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, FileText, Upload, Wallet, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/certi/AddressChip";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMounted } from "@/hooks/use-mounted";
import { useWallet } from "@/hooks/use-wallet";
import { isDemoMode } from "@/lib/chain";
import { decodeError } from "@/lib/errors";
import { shortAddress } from "@/lib/format";
import { setOrgLabel } from "@/lib/orgNames";
import {
  DOC_MIMES,
  INSTITUTE_TYPES,
  MAX_DOCS,
  MAX_DOC_BYTES,
  applicationFields,
  getApplicationStatus,
  type ApplicationFields,
  type ApplicationRecord,
} from "@/lib/applications";
import { applyForOrg, loadMyApplication } from "@/lib/applications-client";
import { Field } from "./shared";

const EMPTY: ApplicationFields = {
  instituteName: "",
  instituteType: "University",
  registrationNumber: "",
  country: "",
  state: "",
  city: "",
  address: "",
  website: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  description: "",
};

function Notice({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <Card className="mx-auto w-full max-w-xl shadow-elegant">
      <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
        <div className="rounded-2xl bg-muted p-4 text-muted-foreground">{icon}</div>
        <h1 className="font-display text-xl font-bold text-foreground">{title}</h1>
        {children}
      </CardContent>
    </Card>
  );
}

export function ApplyForm({ onRefresh }: { onRefresh: () => void }) {
  const { address } = useWallet();
  const mounted = useMounted();
  const qc = useQueryClient();
  const demo = mounted && isDemoMode();
  const [fields, setFields] = useState<ApplicationFields>(EMPTY);
  const [files, setFiles] = useState<File[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [prev, setPrev] = useState<ApplicationRecord | null>(null);

  const status = useQuery({
    queryKey: ["application-status", address?.toLowerCase()],
    enabled: !!address && mounted && !demo,
    staleTime: 15_000,
    queryFn: () => getApplicationStatus({ data: { wallet: address ?? "" } }),
  });


  console.log("APPLICATION STATUS DEBUG:", {
  wallet: address,
  isLoading: status.isLoading,
  isError: status.isError,
  error: status.error,
  data: status.data,
  isFetching: status.isFetching,
});

  const set = (k: Exclude<keyof ApplicationFields, "instituteType">) => (v: string) =>
    setFields((f) => ({ ...f, [k]: v }) as ApplicationFields);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      if (!(DOC_MIMES as readonly string[]).includes(f.type)) return void toast.error(`"${f.name}" must be a PDF, PNG or JPEG.`);
      if (f.size > MAX_DOC_BYTES) return void toast.error(`"${f.name}" is larger than 2 MB.`);
      next.push(f);
    }
    if (next.length > MAX_DOCS) return void toast.error(`Upload at most ${MAX_DOCS} documents.`);
    setFiles(next);
  };

  const loadReason = async () => {
    setBusy(true);
    try {
      const rec = await loadMyApplication();
      if (rec) {
        setPrev(rec);
        const p = applicationFields.safeParse(rec);
        if (p.success) setFields(p.data);
      }
      setShowForm(true);
    } catch (e) {
      toast.error(decodeError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = applicationFields.safeParse(fields);
    if (!parsed.success) return void toast.error(parsed.error.issues[0]?.message ?? "Check the form.");
    if (!files.length) return void toast.error("Upload at least one supporting document.");
    if (!consent) return void toast.error("Please confirm the consent box.");
    setBusy(true);
    const id = toast.loading("Sign the message in your wallet…");
    try {
      const r = await applyForOrg(parsed.data, files);
      setOrgLabel(r.orgCode, { name: parsed.data.instituteName });
      toast.success("Application submitted", { id });
      setShowForm(false);
      setPrev(null);
      setFiles([]);
      setConsent(false);
      await qc.invalidateQueries({ queryKey: ["application-status"] });
    } catch (err) {
      toast.error(decodeError(err).message, { id });
    } finally {
      setBusy(false);
    }
  };

  if (demo)
    return (
      <Notice icon={<Wallet className="size-8" />} title="This wallet is not registered">
        <p className="text-sm text-muted-foreground">Demo mode has no backend, so applications are disabled. Use the admin account to register organisations.</p>
      </Notice>
    );
  if (status.isLoading) return <Skeleton className="mx-auto h-64 w-full max-w-xl rounded-2xl" />;

  const state = status.data?.status;
  const wallet = address ? (
    <CopyButton text={address} label={`Copy ${shortAddress(address)}`} />
  ) : null;

  if (status.isError || state === "unavailable")
    return (
      <Notice icon={<Wallet className="size-8" />} title="Applications are unavailable">
        <p className="text-sm text-muted-foreground">We can't take applications right now. Send your wallet address and organisation details to the CertiChain admin.</p>
        {wallet}
      </Notice>
    );

  if (state === "pending" || state === "approved")
    return (
      <Notice icon={<Clock className="size-8 text-warning" />} title="Application under review">
        <p className="text-sm text-muted-foreground">The CertiChain admin is verifying your organisation and documents. You can use the organisation portal once it is approved.</p>
        <Button variant="outline" onClick={() => { void status.refetch(); onRefresh(); }}>Check status again</Button>
      </Notice>
    );

  if (state === "rejected" && !showForm)
    return (
      <Notice icon={<XCircle className="size-8 text-danger" />} title="Application rejected">
        <p className="text-sm text-muted-foreground">Your application was not approved. View the reason, fix the details and apply again.</p>
        <Button disabled={busy} onClick={() => void loadReason()}>{busy ? "Waiting for signature…" : "View reason and re-apply"}</Button>
      </Notice>
    );

  return (
    <Card className="mx-auto w-full max-w-3xl shadow-elegant">
      <CardContent className="p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-foreground">Apply as an organisation</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Only approved organisations can issue certificates. The admin verifies your details and documents, then approves your wallet {address ? `(${shortAddress(address)})` : ""}.
        </p>
        {prev?.rejectionReason ? (
          <p role="alert" className="mt-4 rounded-lg border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
            Rejected: {prev.rejectionReason}
          </p>
        ) : null}
        <form onSubmit={(e) => void submit(e)} className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Full institute name" value={fields.instituteName} setValue={set("instituteName")} required /></div>
            <div>
              <Label>Institute type</Label>
              <Select value={fields.instituteType} onValueChange={(v) => setFields((f) => ({ ...f, instituteType: v as ApplicationFields["instituteType"] }))}>
                <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>{INSTITUTE_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Field label="Registration / accreditation no." value={fields.registrationNumber} setValue={set("registrationNumber")} required />
            <Field label="Country" value={fields.country} setValue={set("country")} required />
            <Field label="State / region" value={fields.state} setValue={set("state")} />
            <Field label="City" value={fields.city} setValue={set("city")} required />
            <Field label="Website" value={fields.website} setValue={set("website")} placeholder="https://" />
            <div className="sm:col-span-2">
              <Label htmlFor="addr">Full address</Label>
              <Textarea id="addr" className="mt-2" value={fields.address} onChange={(e) => set("address")(e.target.value)} />
            </div>
            <Field label="Contact person" value={fields.contactName} setValue={set("contactName")} required />
            <Field label="Contact email" type="email" value={fields.contactEmail} setValue={set("contactEmail")} required />
            <Field label="Contact phone" value={fields.contactPhone} setValue={set("contactPhone")} />
            <div className="sm:col-span-2">
              <Label htmlFor="desc">About the institute (optional)</Label>
              <Textarea id="desc" className="mt-2" value={fields.description} onChange={(e) => set("description")(e.target.value)} />
            </div>
          </div>

          <div>
            <Label htmlFor="docs">Supporting documents (PDF, PNG or JPEG, max {MAX_DOCS} files, 2 MB each)</Label>
            <p className="mt-1 text-xs text-muted-foreground">For example the registration certificate, accreditation proof, or an ID of the authorised person.</p>
            <label htmlFor="docs" className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground hover:border-primary/40">
              <Upload className="size-4 text-primary" /> Choose files
              <input id="docs" type="file" multiple accept="application/pdf,image/png,image/jpeg" className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            </label>
            <ul className="mt-2 space-y-1">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-1.5 text-sm">
                  <span className="flex items-center gap-2 truncate"><FileText className="size-4 shrink-0" />{f.name}</span>
                  <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="size-4" /></button>
                </li>
              ))}
            </ul>
          </div>

          <label className="flex items-start gap-2 text-sm text-muted-foreground">
            <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
            I confirm this information is accurate and consent to the CertiChain admin reviewing these documents.
          </label>
          <Button type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit application"}</Button>
          <p className="text-xs text-muted-foreground">Submitting asks your wallet to sign a message. It costs no gas.</p>
        </form>
      </CardContent>
    </Card>
  );
}