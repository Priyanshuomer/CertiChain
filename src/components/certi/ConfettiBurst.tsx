import { useEffect, useState } from "react";

const COLORS = ["oklch(0.64 0.2 268)", "oklch(0.7 0.15 200)", "oklch(0.75 0.15 150)", "oklch(0.78 0.14 80)", "oklch(0.7 0.2 350)"];

/** Lightweight CSS confetti burst, shown after successful mints. */
export function ConfettiBurst({ trigger }: { trigger: number }) {
  const [pieces, setPieces] = useState<{ id: number; left: number; delay: number; color: string; size: number }[]>([]);

  useEffect(() => {
    if (!trigger) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    setPieces(
      Array.from({ length: 40 }, (_, i) => ({
        id: trigger * 1000 + i,
        left: Math.random() * 100,
        delay: Math.random() * 0.4,
        color: COLORS[i % COLORS.length] ?? COLORS[0]!,
        size: 6 + Math.random() * 6,
      }))
    );
    const t = setTimeout(() => setPieces([]), 2600);
    return () => clearTimeout(t);
  }, [trigger]);

  if (!pieces.length) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="absolute top-[-10px] animate-confetti-fall"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 0.6,
            background: p.color,
            animationDelay: `${p.delay}s`,
            borderRadius: 2,
          }}
        />
      ))}
    </div>
  );
}