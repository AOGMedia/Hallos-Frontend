"use client"
import Image from "next/image";
import Link from "next/link";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import SearchIcon from "@/components/icons/SearchIcon";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useHeaderSession } from "@/components/nav/account/useHeaderSession";
import {
  AccountPlaceholder,
  DesktopAccount,
  MobileAccountCard,
  MobileAvatarLink,
} from "@/components/nav/account/HeaderAccount";
import { VISITOR_ONLY_CLASS } from "@/components/nav/account/savedLogin";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, ChevronDown, Newspaper, CalendarDays, ShoppingBag } from "lucide-react";
import { NAV_PANEL_CARD, NavMegaPanel, type NavPanelFeature, type NavPanelLink } from "@/components/nav/NavMegaPanel";
import { MARKET_ON } from "@/features/marketplace/flags";

const COMPANY_LINKS: NavPanelLink[] = [
  // Only in builds with the marketplace switched on; the page itself handles "not open yet".
  ...(MARKET_ON
    ? [{ label: "Marketplace", description: "Buy from creators, or open your own store", href: "/marketplace", icon: ShoppingBag }]
    : []),
  {
    label: "Blog",
    description: "Stories, product updates, and ideas from the team",
    href: "/blog",
    icon: Newspaper,
  },
  {
    label: "Events",
    description: "Live sessions, cohorts, and community meetups",
    href: "/events",
    icon: CalendarDays,
  },
];

const COMPANY_FEATURE: NavPanelFeature = {
  eyebrow: "Featured",
  title: "Live sessions run every week",
  text: "See what's coming up next.",
  href: "/events",
  cta: "View events",
};

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const pathname = usePathname();
  // Re-checked on every navigation: this header stays mounted across pages.
  const session = useHeaderSession();
  const signedIn = session.status !== "signedOut";

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const companyContainerRef = useRef<HTMLDivElement>(null);

  // Close the search field and company dropdown on an outside click, and the
  // dropdown on Escape — both are transient overlays, not persistent nav state.
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (companyContainerRef.current && !companyContainerRef.current.contains(e.target as Node)) {
        setCompanyOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setCompanyOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const isAuthRoute = pathname==="/signin" || pathname==="/signup" || pathname.startsWith("/dashboard")|| pathname.startsWith("/live")|| pathname.startsWith("/not-found")|| pathname.startsWith("/payments")|| pathname.startsWith("/series")|| pathname.startsWith("/series/")||pathname.startsWith("/admin")||pathname.startsWith("/campaign/")||pathname.startsWith("/email-portal")||pathname.startsWith("/feedback/")||pathname.startsWith("/quiz-classes/studio")||/^\/quiz-classes\/[^/]+\/room/.test(pathname);

  const isCourseRoute = pathname.startsWith("/course");
  const isQuizRoute = pathname === "/quiz-classes" || pathname.startsWith("/quiz-classes/");
  const isBlogRoute = pathname.startsWith("/blog");
  const isEventsRoute = pathname.startsWith("/events");
  const isMarketRoute = pathname === "/marketplace" || pathname.startsWith("/marketplace/");

  // Signed-in people get the app's own navigation (a Back bar on these pages),
  // not the visitor menu with Log In / Sign Up.
  if (isAuthRoute || ((isCourseRoute || isBlogRoute || isEventsRoute || isQuizRoute || isMarketRoute) && signedIn)) {
    return null;
  }
  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-[#000000] backdrop-blur-lg border-b border-border">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-4 flex items-center justify-between gap-4 lg:gap-8">
        <Link href="/">
          <Image
            src="/transparentlogo.svg"
            alt="Hallos"
            width={120}
            height={30}
            className="flex-shrink-0 lg:w-[183px] lg:h-[45px]"
          />
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-4 lg:gap-10 ml-auto">
          <Link
            href="/"
            className="text-nav hover:text-accent-cyan transition-colors"
          >
            Home
          </Link>
          <Link
            href="/classes"
            className="text-nav hover:text-accent-cyan transition-colors"
          >
            Classes
          </Link>
          <Link
            href="/course"
            prefetch={false}
            className="hidden xl:block text-nav hover:text-accent-cyan transition-colors"
          >
            {" "}
          Self-Paced Courses
          </Link>

          {/* Company mega-panel */}
          <div ref={companyContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setCompanyOpen((open) => !open)}
              aria-expanded={companyOpen}
              className="flex items-center gap-1 text-nav hover:text-accent-cyan transition-colors"
            >
              Company
              <ChevronDown
                size={16}
                className={`transition-transform ${companyOpen ? "rotate-180" : ""}`}
              />
            </button>

            <AnimatePresence>
              {companyOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className={`absolute top-full right-0 mt-4 w-[min(420px,calc(100vw-2.5rem))] ${NAV_PANEL_CARD}`}
                >
                  <NavMegaPanel
                    heading="Company"
                    links={COMPANY_LINKS}
                    featured={COMPANY_FEATURE}
                    onNavigate={() => setCompanyOpen(false)}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Search toggle */}
          <div ref={searchContainerRef} className="relative flex items-center">
            <button
              type="button"
              onClick={() => setSearchOpen((open) => !open)}
              aria-expanded={searchOpen}
              aria-label={searchOpen ? "Close search" : "Open search"}
              className="p-1.5 text-[#f2f2f2] hover:text-accent-cyan transition-colors"
            >
              {searchOpen ? <X size={20} /> : <SearchIcon width={20} height={20} color="currentColor" />}
            </button>

            <AnimatePresence>
              {searchOpen && (
                <motion.div
                  initial={{ opacity: 0, width: 0 }}
                  animate={{ opacity: 1, width: 260 }}
                  exit={{ opacity: 0, width: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="absolute top-full right-0 mt-3 overflow-hidden"
                >
                  <div className="glass-effect bg-[#1F2636]! rounded-lg w-[260px]">
                    <Input
                      autoFocus
                      placeholder="Search"
                      icon={<SearchIcon width={20} height={20} color="#F2F2F2" />}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <span className="w-px h-5 bg-border" />
          {/* Signed in: their account instead of Log In / Sign Up.
              While a saved login is checked, the visitor buttons stay hidden. */}
          {session.status === "signedIn" && session.user ? (
            <DesktopAccount user={session.user} />
          ) : session.status === "checking" ? (
            <AccountPlaceholder withButton />
          ) : (
            <>
              <Link
                href="/signin"
                className={`text-nav hover:text-accent-cyan transition-colors text-sm lg:text-base ${VISITOR_ONLY_CLASS}`}
              >
                Log In
              </Link>
              <Link href="/signup" className={VISITOR_ONLY_CLASS}>
                <Button variant="primary" size="sm" className="lg:px-6 lg:py-3">
                  Sign Up
                </Button>
              </Link>
            </>
          )}
        </nav>

        <div className="lg:hidden flex items-center gap-2">
          {/* Phones: the avatar goes straight to the dashboard */}
          {session.status === "signedIn" && session.user ? (
            <MobileAvatarLink user={session.user} />
          ) : session.status === "checking" ? (
            <AccountPlaceholder />
          ) : null}

          {/* Mobile Hamburger Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-[#f2f2f2] hover:text-accent-cyan transition-colors"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="lg:hidden overflow-hidden bg-[#000000] border-t border-border"
          >
            <motion.nav
              initial={{ y: -20 }}
              animate={{ y: 0 }}
              exit={{ y: -20 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col px-4 py-4 space-y-4"
            >
              {/* Signed in: who they are, first — like an app's account header */}
              {session.status === "signedIn" && session.user && (
                <MobileAccountCard user={session.user} onNavigate={() => setMobileMenuOpen(false)} />
              )}

              {/* Mobile Search — always visible on the mobile menu, no toggle
                  needed since the menu itself is already an explicit action */}
              <div className="glass-effect bg-[#1F2636]! rounded-lg w-full">
                <Input
                  placeholder="Search"
                  icon={<SearchIcon width={20} height={20} color="#F2F2F2" />}
                />
              </div>

              {/* Mobile Navigation Links */}
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="text-nav hover:text-accent-cyan transition-colors py-2"
              >
                Home
              </Link>
              <Link
                href="/classes"
                onClick={() => setMobileMenuOpen(false)}
                className="text-nav hover:text-accent-cyan transition-colors py-2"
              >
                Classes
              </Link>
              <Link
                href="/course"
                onClick={() => setMobileMenuOpen(false)}
                prefetch={false}
                className="text-nav hover:text-accent-cyan transition-colors py-2"
              >
                Self-Paced Courses
              </Link>

              {/* Company links, flattened for mobile rather than nested
                  behind a second dropdown-in-a-dropdown */}
              <div className="pt-1">
                <span className="block text-xs uppercase tracking-wider text-text-secondary mb-2">
                  Company
                </span>
                <div className="flex flex-col space-y-3 pl-2">
                  {COMPANY_LINKS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-nav hover:text-accent-cyan transition-colors"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>

              {/* Mobile Auth Buttons — visitors only */}
              {session.status === "signedOut" && (
                <>
                  <div className="h-px bg-border my-2" />
                  <Link
                    href="/signin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-nav hover:text-accent-cyan transition-colors py-2 text-center"
                  >
                    Log In
                  </Link>
                  <Link href="/signup" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="primary" size="sm" className="w-full">
                      Sign Up
                    </Button>
                  </Link>
                </>
              )}
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
