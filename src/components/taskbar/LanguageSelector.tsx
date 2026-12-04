"use client";
import React, { useState, useEffect } from "react";
import { ChevronDown, Globe } from "lucide-react";
const languages = [
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "pt", name: "Português" },
  { code: "fr", name: "Français" },
  { code: "ht", name: "Kreyòl Ayisyen" },
];
declare global {
  interface Window {
    googleTranslateElementInit?: (() => void) | undefined;
    google?: {
      translate: {
        TranslateElement: TranslateElementConstructor;
      };
    };
  }
  interface TranslateElementConstructor {
    new (
      options: {
        pageLanguage: string;
        includedLanguages?: string;
        layout: unknown;
        autoDisplay?: boolean;
      },
      containerId: string
    ): void;
    InlineLayout: {
      SIMPLE: unknown;
    };
  }
}
// "nav" is the desktop header control; "pill" is the compact "View this site
// in" chip on the welcome popup; "menu" is the radio list in the phone menu. Both share one Google Translate setup.
export default function LanguageSelector({
  variant = "nav",
}: { variant?: "nav" | "pill" | "menu" } = {}) {
  const [currentLanguage, setCurrentLanguage] = useState("en");
  const [isInitialized, setIsInitialized] = useState(false);
  const [open, setOpen] = useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  // Initialize Google Translate
  useEffect(() => {
    if (isInitialized) return;
    // Another instance (header + popup) already set Google Translate up.
    if (document.getElementById("google_translate_element")) {
      setIsInitialized(true);
      return;
    }
    // Create hidden Google Translate element
    const container = document.createElement("div");
    container.id = "google_translate_element";
    container.style.display = "none";
    container.setAttribute("aria-hidden", "true");
    container.style.position = "absolute";
    container.style.left = "-9999px";
    container.style.visibility = "hidden";
    document.body.appendChild(container);
    // Initialize Google Translate
    window.googleTranslateElementInit = () => {
      if (window.google?.translate?.TranslateElement) {
        new window.google.translate.TranslateElement(
          {
            pageLanguage: "en",
            includedLanguages: "en,es,pt,fr,ht",
            layout:
              window.google.translate.TranslateElement.InlineLayout.SIMPLE,
            autoDisplay: false,
          },
          "google_translate_element"
        );
        // Hide Google Translate UI elements
        setTimeout(() => {
          const style = document.createElement("style");
          style.textContent = `
            .goog-te-banner-frame,
            .goog-te-menu-frame,
            #goog-gt-tt,
            .goog-te-ftab-float,
            .goog-te-balloon-frame {
              display: none !important;
            }
            .goog-text-highlight {
              background: none !important;
              box-shadow: none !important;
            }
          `;
          document.head.appendChild(style);
        }, 1000);
      }
    };
    // Load Google Translate script
    if (!document.querySelector('script[src*="translate.google.com"]')) {
      const script = document.createElement("script");
      script.src =
        "//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      document.body.appendChild(script);
    } else if (window.google?.translate) {
      window.googleTranslateElementInit();
    }
    setIsInitialized(true);
  }, []);
  // Load saved language on mount
  useEffect(() => {
    const savedLang = localStorage.getItem("selected-language") || "en";
    setCurrentLanguage(savedLang);
    // Apply saved language if it's Spanish
    if (savedLang === "es") {
      setTimeout(() => {
        document.cookie = "googtrans=/en/es; path=/";
      }, 2000);
    }
  }, []);
  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);
  const changeLanguage = (langCode: string) => {
    setOpen(false);
    if (langCode === currentLanguage) return;
    setCurrentLanguage(langCode);
    localStorage.setItem("selected-language", langCode);
    if (langCode !== "en") {
      // Set Google Translate cookie for selected language
      document.cookie = `googtrans=/en/${langCode}; path=/`;
      window.location.reload();
    } else {
      // Reset to English
      document.cookie =
        "googtrans=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
      window.location.reload();
    }
  };
  const list = open && (
    <ul
      className={`absolute left-0 z-[201] mt-1 min-w-40 list-none overflow-hidden rounded-lg bg-white py-1 shadow-[0_4px_16px_rgba(0,0,0,0.15)] ${
        variant === "pill" ? "top-full" : "top-[calc(50%+1.25rem)]"
      }`}
      role="listbox"
      tabIndex={-1}
    >
      {languages.map((language) => (
        <li
          key={language.code}
          role="option"
          aria-selected={currentLanguage === language.code}
          tabIndex={0}
          className="cursor-pointer px-6 py-3 text-left text-base text-brand-primary outline-none transition-colors duration-200 hover:bg-brand-primary hover:text-white focus:bg-brand-primary focus:text-white aria-selected:bg-brand-primary aria-selected:text-white"
          onClick={() => changeLanguage(language.code)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") changeLanguage(language.code);
          }}
        >
          {language.name}
        </li>
      ))}
    </ul>
  );

  if (variant === "menu") {
    const current = languages.find((l) => l.code === currentLanguage)?.name ?? "English";
    return (
      <div className="px-5 pb-4">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full cursor-pointer items-center justify-between rounded-none border-none bg-transparent px-0 py-3 text-lg font-semibold text-fg hover:bg-transparent"
        >
          Language
          <span className="flex items-center gap-1 text-sm font-medium text-fg-muted">
            {current}
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`transition-transform ${open ? "rotate-180" : ""}`}
            />
          </span>
        </button>
        {open && (
          <div role="radiogroup" aria-label="Language" className="flex flex-col">
            {languages.map((language) => (
              <label
                key={language.code}
                className={`flex cursor-pointer items-center gap-3 py-2.5 text-base ${
                  currentLanguage === language.code ? "font-bold text-fg" : "text-fg"
                }`}
              >
                <input
                  type="radio"
                  name="site-language"
                  checked={currentLanguage === language.code}
                  onChange={() => changeLanguage(language.code)}
                  className="size-5 accent-brand-primary"
                />
                {language.name}
              </label>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (variant === "pill") {
    return (
      <div className="relative inline-flex" ref={dropdownRef}>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-surface-muted bg-white px-3 py-1 text-xs text-fg-muted shadow-none hover:bg-surface-subtle"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          View this site in:
          <b className="text-fg">
            {languages.find((l) => l.code === currentLanguage)?.name ?? "English"}
          </b>
          <ChevronDown size={12} aria-hidden="true" />
        </button>
        {list}
      </div>
    );
  }

  return (
    <div className="relative flex h-(--nav-h) items-center" ref={dropdownRef}>
      <button
        type="button"
        className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border-none bg-transparent px-3 py-1.5 text-[0.9rem] font-semibold text-white shadow-none outline-none transition-all duration-300 hover:bg-white/10"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Globe size={15} aria-hidden="true" />
        <span>{languages.find((l) => l.code === currentLanguage)?.name ?? "English"}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {list}
    </div>
  );
}
