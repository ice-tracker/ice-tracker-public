"use client";
import { useState, useEffect, useRef } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

import { BookOpen, Info } from "lucide-react";

// With a `label` it renders as an outlined text button (the data page header);
// without one, the original small "i" circle.
const InfoButton = ({ pdfUrl, label }: { pdfUrl: string; label?: string }) => {
  const [open, setOpen] = useState(false);
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pdfWidth, setPdfWidth] = useState(760);
  const pdfViewerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const updateWidth = () => {
      if (pdfViewerRef.current) {
        setPdfWidth(Math.min(760, pdfViewerRef.current.clientWidth));
      }
    };
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, [open]);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
  };

  return (
    <>
      {label ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border-[1.5px] border-brand-primary bg-white px-4 py-2 text-[0.9rem] font-semibold text-brand-primary hover:bg-brand-primary-light max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:text-sm max-md:underline max-md:underline-offset-2 max-md:hover:bg-transparent"
        >
          <BookOpen size={15} aria-hidden="true" className="max-md:hidden" />
          <Info size={16} aria-hidden="true" className="md:hidden" /> {label}
        </button>
      ) : (
      <div className="group relative inline-flex items-center">
        <button
            className="flex size-5.5 min-h-5.5 min-w-5.5 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-brand-primary bg-brand-primary-light p-0 text-xs leading-none font-semibold text-brand-primary transition-colors duration-200 hover:bg-brand-primary hover:text-white"
            onClick={() => setOpen(true)}
            aria-label="Open info PDF"
        >
            i
        </button>
        <span className="pointer-events-none absolute top-1/2 left-[calc(100%+8px)] -translate-y-1/2 rounded bg-brand-primary-light px-2 py-1 text-[0.5em] font-normal whitespace-nowrap text-brand-primary opacity-0 transition-opacity duration-200 group-hover:opacity-100 after:absolute after:top-1/2 after:right-full after:-translate-y-1/2 after:border-4 after:border-transparent after:border-r-brand-primary-light after:content-['']">View Data Handbook</span>
     </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/40" onClick={() => setOpen(false)}>
          <div className="flex max-h-[90vh] w-[90vw] max-w-205 flex-col overflow-visible rounded-md border border-line bg-white p-0 shadow-[0_8px_32px_rgba(81,31,114,0.15)]" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end border-b border-surface-muted px-2 py-1.5">
              <button className="cursor-pointer border-none bg-transparent text-base leading-none text-fg-muted opacity-60 transition-opacity duration-200 hover:bg-button-hover hover:opacity-100" onClick={() => setOpen(false)}>
                ×
              </button>
            </div>

            <div className="flex min-h-0 flex-1 justify-center overflow-y-auto bg-surface-subtle p-4" ref={pdfViewerRef}>
              <Document
                file={pdfUrl}
                onLoadSuccess={onDocumentLoadSuccess}
                onLoadError={(e) => console.error("PDF load error:", e)}
                onSourceError={(e) => console.error("PDF source error:", e)}
              >
                {numPages && Array.from({ length: numPages }, (_, i) => (
                  <Page key={i + 1} pageNumber={i + 1} width={pdfWidth} />
                ))}
              </Document>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default InfoButton;