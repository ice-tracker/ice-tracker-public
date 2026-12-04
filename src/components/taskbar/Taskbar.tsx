import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useUser, useClerk } from "@clerk/nextjs";
import { Menu, Phone, X } from "lucide-react";
import LanguageSelector from "./LanguageSelector";
import HotlineBar, { HOTLINE_DISPLAY, HOTLINE_TEL } from "./HotlineBar";

export { HOTLINE_DISPLAY, HOTLINE_TEL };

const Taskbar = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { isSignedIn } = useUser();
  const { signOut } = useClerk();
  const pathname = usePathname();

  // The phone menu covers the page, so stop the page behind it scrolling.
  useEffect(() => {
    if (!isMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isMenuOpen]);

  // ---- desktop (>= 1025px): text links with an orange current-page underline
  const navLink =
    "relative flex h-(--nav-h) items-center px-3 text-[0.95rem] font-semibold text-on-brand transition-colors hover:text-accent-highlight";
  const currentUnderline =
    "after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t after:bg-accent-orange after:content-['']";
  const deskLink = (href: string) =>
    pathname === href ? `${navLink} ${currentUnderline}` : navLink;
  const outlineBtn =
    "ml-2 inline-flex cursor-pointer items-center justify-center rounded-md border-[1.5px] border-white/80 bg-transparent px-3.5 py-1.5 text-[0.9rem] font-semibold text-on-brand transition-colors hover:bg-white/10";

  // ---- phone/tablet menu: full-width rows; the current page is tinted with a
  // purple bar on its left edge (Figma "Updated mobile").
  const menuRow =
    "flex w-full cursor-pointer items-center rounded-none border-0 border-l-4 px-5 py-3.5 text-left text-lg font-semibold text-fg hover:bg-surface-subtle";
  const menuLink = (href: string) =>
    pathname === href
      ? `${menuRow} border-brand-primary bg-brand-primary-light text-brand-primary`
      : `${menuRow} border-transparent bg-transparent`;
  const closeMenu = () => setIsMenuOpen(false);

  return (
    <nav className="relative z-[100000] bg-brand-primary p-0 text-white shadow-card">
      <div className="mx-auto flex h-(--nav-h) items-center justify-between gap-4 px-6 max-lg:px-4">
        <Link href="/" passHref className="min-w-0" onClick={closeMenu}>
          <h1 className="m-0 truncate text-[1.35rem] font-bold text-on-brand max-lg:text-[0.95rem] max-[380px]:text-[0.875rem] max-[340px]:text-[0.8rem]">
            Immigration Enforcement Reporter
          </h1>
        </Link>

        <button
          className="hidden shrink-0 cursor-pointer border-none bg-transparent p-1.5 text-white hover:bg-white/10 max-lg:flex"
          onClick={() => setIsMenuOpen((o) => !o)}
          aria-label={isMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={isMenuOpen}
        >
          {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>

        {/* Desktop nav */}
        <div className="flex items-center gap-1 max-lg:hidden">
          <Link href="/" className={deskLink("/")}>
            Map
          </Link>
          <Link href="/data" className={deskLink("/data")}>
            Data
          </Link>
          <Link href="/about-us" className={deskLink("/about-us")}>
            About Us
          </Link>
          {isSignedIn && (
            <Link href="/report" className={deskLink("/report")}>
              Report
            </Link>
          )}

          <LanguageSelector />

          {isSignedIn ? (
            <button onClick={() => signOut()} className={outlineBtn}>
              Log out
            </button>
          ) : (
            <Link
              href="/sign-in"
              className={pathname === "/sign-in" ? `${outlineBtn} bg-white/15` : outlineBtn}
            >
              Log in
            </Link>
          )}

          {/* The hotline is how sightings are reported, so it is the header's
              primary action. A tel: link, so it dials on a phone. */}
          <a
            href={HOTLINE_TEL}
            className="ml-3 inline-flex items-center gap-2 rounded-lg bg-hotline px-4 py-2 text-[0.9rem] font-bold whitespace-nowrap text-fg shadow-[0_1px_3px_rgba(0,0,0,0.2)] transition-[filter] hover:brightness-95"
          >
            <Phone size={15} strokeWidth={2.5} className="text-accent-orange" />
            Report a sighting · {HOTLINE_DISPLAY}
          </a>
        </div>
      </div>

      {/* Phone/tablet menu: covers everything below the header. */}
      {isMenuOpen && (
        <div className="fixed inset-x-0 top-(--nav-h) bottom-0 z-[100000] overflow-y-auto bg-white pb-(--hotline-h) text-fg lg:hidden">
          <div className="flex flex-col pt-2">
            <Link href="/" className={menuLink("/")} onClick={closeMenu}>
              Map
            </Link>
            <Link href="/about-us" className={menuLink("/about-us")} onClick={closeMenu}>
              About Us
            </Link>
            <Link href="/data" className={menuLink("/data")} onClick={closeMenu}>
              Data
            </Link>
            {isSignedIn && (
              <Link href="/report" className={menuLink("/report")} onClick={closeMenu}>
                Report
              </Link>
            )}
            {isSignedIn ? (
              <button
                type="button"
                className={`${menuRow} border-transparent bg-transparent`}
                onClick={() => {
                  closeMenu();
                  signOut();
                }}
              >
                Log Out
              </button>
            ) : (
              <Link href="/sign-in" className={menuLink("/sign-in")} onClick={closeMenu}>
                Log In
              </Link>
            )}
          </div>
          <hr className="mx-5 my-2 border-0 border-t border-surface-muted" />
          <LanguageSelector variant="menu" />
          <HotlineBar className="z-[100001]" />
        </div>
      )}
    </nav>
  );
};

export default Taskbar;
