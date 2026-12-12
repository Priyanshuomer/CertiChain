import { Link, useMatchRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Award, Building2, ClipboardList, GraduationCap, Menu, Shield, ShieldCheck, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "./ThemeToggle";
import { ConnectWalletButton } from "./ConnectWalletButton";
import { useRoles } from "@/hooks/use-roles";
import { cn } from "@/lib/utils";

type NavTo = "/verify" | "/student" | "/org" | "/admin" | "/admin/applications";

interface NavItem {
  to: NavTo;
  label: string;
  icon: LucideIcon;
  /** undefined = always available */
  needs?: "student" | "org" | "admin";
}

const LINKS: NavItem[] = [
  { to: "/verify", label: "Verify", icon: ShieldCheck },
  { to: "/student", label: "Student", icon: GraduationCap, needs: "student" },
  { to: "/org", label: "Organisation", icon: Building2, needs: "org" },
  { to: "/admin", label: "Admin", icon: Shield, needs: "admin" },
  { to: "/admin/applications", label: "Applications", icon: ClipboardList, needs: "admin" },
];

function NavLinks({
  items,
  isActive,
  onNavigate,
}: {
  items: NavItem[];
  isActive: (to: NavTo) => boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex items-center gap-1" aria-label="Main">
      {items.map((l) => (
        <Link
          key={l.to}
          to={l.to}
          {...(onNavigate ? { onClick: onNavigate } : {})}
          className={cn(
            "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            isActive(l.to)
              ? "bg-accent text-accent-foreground"
              : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
          )}
        >
          <l.icon className="size-4" aria-hidden />
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function Navbar() {
  const roles = useRoles();
  const match = useMatchRoute();
  const [open, setOpen] = useState(false);

  const isActive = (to: NavTo) => {
    if (to === "/admin") return Boolean(match({ to: "/admin", fuzzy: true })) && !match({ to: "/admin/applications" });
    return Boolean(match({ to, fuzzy: true }));
  };

  const visible = LINKS.filter((l) => {
    if (!l.needs) return true;
    if (l.needs === "student") return roles.address != null;
    // any connected wallet can open /org: approved orgs mint, others see status or the application form
    if (l.needs === "org") return roles.address != null;
    return roles.isAdmin;
  });

  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/75 backdrop-blur-xl print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-xl bg-gradient-primary text-primary-foreground shadow-elegant">
              <Award className="size-4" aria-hidden />
            </span>
            <span className="font-display text-lg font-bold tracking-tight">
              Certi<span className="text-gradient">Chain</span>
            </span>
          </Link>
          <div className="hidden md:block">
            <NavLinks items={visible} isActive={isActive} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <ConnectWalletButton />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild className="md:hidden">
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" aria-describedby={undefined} className="rounded-t-3xl px-6 py-6">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="flex flex-col gap-1">
                {visible.map((l) => (
                  <Link
                    key={l.to}
                    to={l.to}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-foreground hover:bg-accent"
                  >
                    <l.icon className="size-4 text-primary" aria-hidden />
                    {l.label}
                  </Link>
                ))}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}