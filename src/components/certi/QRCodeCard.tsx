import { QRCodeSVG } from "qrcode.react";
import { useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";

/** QR code card with PNG download. */
export function QRCodeCard({
  value,
  size = 168,
  label,
  downloadName = "certichain-qr",
  className,
}: {
  value: string;
  size?: number;
  label?: string;
  downloadName?: string;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);

  const download = () => {
    const svg = wrapRef.current?.querySelector("svg");
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 512, 512);
      // 32px white quiet zone so scanners can read the PNG reliably
      ctx.drawImage(img, 32, 32, 448, 448);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `${downloadName}.png`;
      a.click();
    };
    img.onerror = () => toast.error("Couldn't create the QR image.");
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  };

  return (
    <div className={className}>
      <div ref={wrapRef} className="inline-flex flex-col items-center gap-2 rounded-xl border border-border bg-white p-3">
        <QRCodeSVG value={value} size={size} level="M" />
        {label ? <span className="text-[10px] font-medium text-muted-foreground">{label}</span> : null}
      </div>
      <div className="mt-2">
        <Button variant="ghost" size="sm" onClick={download} className="gap-1.5 text-xs">
          <Download className="size-3.5" /> Download QR
        </Button>
      </div>
    </div>
  );
}