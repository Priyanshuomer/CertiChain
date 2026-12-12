import { useEffect, useId, useRef, useState } from "react";
import { QrCode, CameraOff } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Camera QR scanner for the public verify page. html5-qrcode is browser-only,
 * so it is imported inside useEffect and never loads during SSR.
 */
export function QrScanner({ onScan, active }: { onScan: (url: string) => void; active: boolean }) {
  const regionId = `qr-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let running = false;
    let handled = false;
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;
    setError(null);

    const stop = async () => {
      if (!scanner || !running) return;
      running = false;
      try {
        await scanner.stop();
        scanner.clear();
      } catch {
        /* already stopped */
      }
    };

    void (async () => {
      try {
        if (!window.isSecureContext) throw new Error("insecure");
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        scanner = new Html5Qrcode(regionId);
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: 220 },
          (decoded) => {
            if (handled) return; // the same code is reported many times per second
            handled = true;
            onScanRef.current(decoded);
          },
          () => undefined
        );
        running = true;
        if (cancelled) {
          await stop(); // unmounted while the camera was still starting
          return;
        }
        setScanning(true);
      } catch (e) {
        if (cancelled) return;
        setError(
          e instanceof Error && e.message === "insecure"
            ? "The camera needs a secure (https) connection. Type the certificate ID instead."
            : "Camera unavailable. Allow camera access or type the certificate ID instead."
        );
      }
    })();

    return () => {
      cancelled = true;
      setScanning(false);
      void stop();
    };
  }, [active, regionId]);

  if (!active) return null;
  return (
    <div className="flex flex-col items-center gap-3">
      <div id={regionId} className="w-full max-w-xs overflow-hidden rounded-xl border border-border" />
      {scanning ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <QrCode className="size-3.5" /> Point the camera at a certificate QR code
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-danger">
          <CameraOff className="size-3.5" /> {error}
        </p>
      ) : null}
    </div>
  );
}

/** Placeholder shown when the scanner tab has never been opened. */
export function QrScannerPlaceholder({ onEnable }: { onEnable: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-8">
      <QrCode className="size-10 text-primary" aria-hidden />
      <p className="text-sm text-muted-foreground">Scan a certificate QR code with your camera.</p>
      <Button variant="outline" onClick={onEnable}>Enable camera</Button>
    </div>
  );
}