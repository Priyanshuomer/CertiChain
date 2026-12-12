import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

const KEY = "certichain-theme";

function readStored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // private mode / blocked storage
  }
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const stored = readStored();
    const prefers = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const on = stored ? stored === "dark" : prefers;
    setDark(on);
    document.documentElement.classList.toggle("dark", on);
  }, []);

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => {
        const on = !dark;
        setDark(on);
        document.documentElement.classList.toggle("dark", on);
        try {
          localStorage.setItem(KEY, on ? "dark" : "light");
        } catch {
          /* ignore */
        }
      }}
    >
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}