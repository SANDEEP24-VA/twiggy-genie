"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Sparkles, User, LogOut, X, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { apiClient } from "@/lib/api-client";
import { clearGenieState } from "@/lib/genie-storage";
import { useSession } from "@/hooks/useSession";
import { useCart } from "@/hooks/useCart";
import { useToast } from "@/components/ui/Toast";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, refresh } = useSession();
  const { cart, openDrawer, refreshCart } = useCart();
  const { notify } = useToast();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    void refresh();
    void refreshCart();
  }, [pathname, refresh, refreshCart]);

  React.useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const handleLogout = async () => {
    try {
      await apiClient.logout();
      clearGenieState();
      await refresh();
      await refreshCart();
      notify("Signed out securely.", "success");
      setMobileOpen(false);
      router.push("/login");
    } catch {
      notify("Could not complete sign out.", "error");
    }
  };

  const cartCount = cart ? cart.items.reduce((sum, item) => sum + item.quantity, 0) : 0;

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/restaurants", label: "Restaurants" },
    ...(profile ? [{ href: "/genie", label: "Genie AI" }] : []),
    ...(profile ? [{ href: "/orders", label: "Orders" }] : []),
    { href: "/eval", label: "Eval Access" },
    ...(profile ? [{ href: "/profile", label: "Profile" }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 royal-gradient text-[#FFF8E9] border-b border-[#D6A52A]/40 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="w-9 h-9 rounded-xl saffron-gradient flex items-center justify-center text-[#19253B] shadow">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <span className="font-editorial text-lg sm:text-xl font-bold tracking-wide text-[#FFF8E9]">
              TWIGGY GENIE
            </span>
            <span className="hidden sm:inline-block ml-2 text-xs px-2 py-0.5 rounded-full bg-[#D6A52A]/20 text-[#D6A52A] border border-[#D6A52A]/40 font-mono-num">
              INDIA AI OPEN
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1.5" aria-label="Primary navigation">
          {navLinks.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium transition ${
                  active
                    ? "bg-[#D6A52A] text-[#19253B] font-semibold"
                    : "text-[#FFF8E9]/85 hover:bg-white/10"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-2.5">
          {profile && (
            <Button
              variant="primary"
              size="sm"
              onClick={openDrawer}
              aria-label={`Open cart (${cartCount} items)`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Cart</span>
              <span className="font-mono-num bg-[#19253B] text-[#FFF8E9] px-1.5 py-0.5 rounded-md text-xs">
                {cartCount}
              </span>
            </Button>
          )}
          {profile ? (
            <>
              <Link
                href="/profile"
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 border border-[#D6A52A]/30 text-xs"
              >
                <User className="w-3.5 h-3.5 text-[#D6A52A]" />
                <span className="font-medium text-[#FFF8E9]">{profile.name}</span>
                <Badge tone={profile.is_eval ? "saffron" : "gold"}>
                  {profile.is_eval ? "Eval" : profile.diet}
                </Badge>
              </Link>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm" className="text-[#FFF8E9] hover:bg-white/10">
                  Log in
                </Button>
              </Link>
              <Link href="/signup">
                <Button variant="primary" size="sm">
                  Sign up
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="lg:hidden flex items-center gap-2">
          {profile && (
            <button
              type="button"
              onClick={openDrawer}
              aria-label={`Open cart (${cartCount} items)`}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FF941F] text-[#19253B] text-xs font-bold"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span className="font-mono-num">{cartCount}</span>
            </button>
          )}
          <button
            type="button"
            className="p-2 rounded-xl text-[#FFF8E9] hover:bg-white/10"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#D6A52A]/30 bg-[#19253B] px-4 py-4 space-y-2">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#FFF8E9] hover:bg-white/10"
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
            {profile ? (
              <Button variant="outline" size="sm" onClick={handleLogout} className="w-full">
                <LogOut className="w-4 h-4" />
                Logout ({profile.name})
              </Button>
            ) : (
              <>
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" size="sm" className="w-full">
                    Log in
                  </Button>
                </Link>
                <Link href="/signup" onClick={() => setMobileOpen(false)}>
                  <Button variant="primary" size="sm" className="w-full">
                    Sign up
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
