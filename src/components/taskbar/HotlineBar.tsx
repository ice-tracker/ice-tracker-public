import { Phone } from "lucide-react";

export const HOTLINE_DISPLAY = "(617) 370-5023";
export const HOTLINE_TEL = "tel:+16173705023";

// "Call LUCE hotline" bar pinned to the bottom of the screen below 1025px —
// on the map page and inside the open phone menu (Figma "Updated mobile").
// Its height is --hotline-h (globals.css), which the map's bottom sheet sits
// on. Hidden on desktop, where the header carries the hotline button.
const HotlineBar: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div
    className={`fixed inset-x-0 bottom-0 z-[2100] box-border flex h-(--hotline-h) items-center border-t border-surface-muted bg-white px-4 pb-[env(safe-area-inset-bottom,0px)] lg:hidden ${className}`}
  >
    <a
      href={HOTLINE_TEL}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-hotline py-3 text-base font-bold text-fg shadow-[0_1px_3px_rgba(0,0,0,0.15)] active:brightness-95"
    >
      <Phone size={16} strokeWidth={2.5} aria-hidden="true" />
      Call LUCE hotline · {HOTLINE_DISPLAY}
    </a>
  </div>
);

export default HotlineBar;
