// Welcome popup shown on the first visit to the map. A centred dialog on
// desktop; below 1025px a bottom sheet (Figma "Updated mobile"), with the
// hotline languages written in their own language.
import { X } from "lucide-react";
import LanguageSelector from "@/components/taskbar/LanguageSelector";
import { HOTLINE_DISPLAY, HOTLINE_TEL } from "@/components/taskbar/HotlineBar";

interface HomePageProps {
  onClose: () => void;
}

// Hotline menu options, in the order the line announces them:
// [English name, native name, extension].
const HOTLINE_LANGUAGES: [string, string, number][] = [
  ["Spanish", "Español", 1],
  ["English", "English", 2],
  ["Portuguese", "Português", 3],
  ["French", "Français", 4],
  ["Haitian Creole", "Kreyòl Ayisyen", 5],
  ["Mandarin", "中文 (Mandarin)", 6],
];

const HomePage: React.FC<HomePageProps> = ({ onClose }) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
      className="relative flex max-h-[90vh] w-[min(560px,92vw)] flex-col gap-4 overflow-y-auto rounded-2xl bg-surface-warm px-9 pt-7 pb-8 font-body text-fg shadow-popup max-lg:max-h-[88dvh] max-lg:w-full max-lg:gap-3.5 max-lg:rounded-b-none max-lg:px-5 max-lg:pt-3 max-lg:pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]"
    >
      {/* Sheet handle, phones/tablets only. */}
      <span aria-hidden="true" className="mx-auto h-1 w-10 shrink-0 rounded-full bg-brand-primary/40 lg:hidden" />

      <div className="flex items-center justify-between gap-3 max-lg:hidden">
        <LanguageSelector variant="pill" />
        <button
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-surface-muted bg-white p-0 text-fg-muted hover:bg-surface-subtle hover:text-brand-primary"
          onClick={onClose}
          aria-label="Close"
        >
          <X size={16} />
        </button>
      </div>

      <h2
        id="welcome-title"
        className="m-0 font-sans text-[1.9rem] leading-tight font-bold text-brand-primary max-lg:text-[1.4rem]"
      >
        Massachusetts Immigration Enforcement Reporter
      </h2>

      <p className="m-0 text-base font-bold max-lg:text-sm">
        Call the LUCE hotline to report I.C.E. sightings
      </p>

      <a
        href={HOTLINE_TEL}
        className="flex items-center gap-4 rounded-xl bg-hotline px-5 py-4 text-fg no-underline transition-[filter] hover:brightness-95 max-lg:flex-col max-lg:gap-1 max-lg:py-3.5 max-lg:text-center"
      >
        <span className="font-sans text-[2.1rem] leading-none font-bold tracking-tight max-lg:text-[1.75rem]">
          {HOTLINE_DISPLAY}
        </span>
        <span className="text-sm leading-tight max-lg:hidden">
          Every day
          <br />
          <b>6AM – 8PM</b>
        </span>
        <span className="text-xs lg:hidden">Tap to call · Every day, 6AM – 8PM</span>
      </a>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-bold">Hotline languages (phone extensions):</span>
        <dl className="m-0 grid grid-cols-3 gap-x-6 gap-y-2 rounded-xl border border-surface-muted bg-white px-4 py-3 text-sm max-lg:grid-cols-2 max-lg:gap-x-4 max-lg:px-3">
          {HOTLINE_LANGUAGES.map(([en, native, ext]) => (
            <div key={en} className="flex justify-between gap-2">
              <dt>
                <span className="max-lg:hidden">{en}</span>
                <span className="lg:hidden">{native}</span>
              </dt>
              <dd className="m-0 font-bold whitespace-nowrap text-brand-primary">ext {ext}</dd>
            </div>
          ))}
        </dl>
        <span className="text-xs text-fg-muted max-lg:italic">More languages to be added.</span>
      </div>

      <p className="m-0 text-xs leading-snug text-fg-muted">
        This reporter is designed for informational purposes only. It should not
        be used to interfere with or obstruct law enforcement.
      </p>

      <button
        type="button"
        onClick={onClose}
        className="w-full cursor-pointer rounded-lg py-3 font-sans text-base font-bold max-lg:bg-brand-primary-light max-lg:text-fg max-lg:hover:bg-surface-muted"
      >
        Continue to map
      </button>
    </div>
  );
};

export default HomePage;
