"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Taskbar from "@/components/taskbar/Taskbar";
import VerifiedBadge from "@/components/map/left-bar/VerifiedBadge";

const paragraph =
  "m-0 font-body text-left text-[1.05rem] leading-[1.75] text-fg max-md:text-base max-md:leading-[1.7]";
// Phones: a purple bar down the heading's left edge (Figma "Updated mobile").
const heading =
  "m-0 scroll-mt-24 text-[1.6rem] font-bold text-brand-primary max-md:border-l-4 max-md:border-brand-primary max-md:pl-3 max-md:text-[1.25rem]";
const inlineLink = "text-link underline";

const SECTIONS = [
  { id: "about-this-project", label: "About this project" },
  { id: "purpose", label: "Purpose of the map" },
  { id: "verified", label: "Is the data verified?" },
];

export default function AboutUs() {
  // Highlight the section currently in view in the "On this page" list.
  const [active, setActive] = useState(SECTIONS[0].id);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length) setActive(visible[0].target.id);
      },
      { rootMargin: "-20% 0px -60% 0px" },
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <Taskbar />
      <div className="mx-auto grid w-[92%] max-w-275 grid-cols-[12rem_minmax(0,1fr)] gap-16 py-12 max-lg:grid-cols-1 max-lg:gap-6 max-md:w-[95%] max-md:py-6">
        <nav aria-label="On this page" className="pt-24 max-lg:hidden">
          <div className="sticky top-8">
            <div className="mb-3 text-[0.7rem] font-bold tracking-[0.08em] text-fg-muted uppercase">
              On this page
            </div>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className={`block border-l-[3px] pl-3 text-sm ${
                      active === s.id
                        ? "border-accent-orange font-bold text-brand-primary"
                        : "border-transparent text-fg-muted hover:text-brand-primary"
                    }`}
                  >
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <article className="flex max-w-180 flex-col gap-6 max-md:gap-5">
          <h1 className="m-0 text-[3rem] font-bold text-brand-primary max-md:text-[2.25rem]">
            About Us
          </h1>
          <p className="m-0 font-body text-[1.25rem] leading-normal font-bold text-fg max-md:hidden">
            A long-lasting, verified record of ICE enforcement in Massachusetts —
            built by LUCE and the BU School of Law Immigrants&rsquo; Rights and
            Human Trafficking Clinic.
          </p>

          <section id="about-this-project" className="flex flex-col gap-4">
            <h2 className={heading}>About This Project</h2>
            <p className={paragraph}>
              Immigration enforcement in the United States has always been
              marked by racism and human rights violations. However, recent
              changes in the way that ICE enforcement is carried out have
              worsened the already devastating impact of immigration detention
              and deportation on people across the nation.
              <a
                href="#footnote-1"
                className="align-super text-[0.75em] leading-[0] text-link no-underline"
              >
                1
              </a>{" "}
              In Massachusetts, communities impacted by immigration enforcement
              have reported increasing patterns of intimidation, harassment, and
              violence by immigration enforcement officers and agents.
            </p>
            <p className={paragraph}>
              <a
                href="https://www.lucemass.org/"
                target="_blank"
                rel="noopener noreferrer"
                className={inlineLink}
              >
                LUCE
              </a>{" "}
              and Boston University School of Law Immigrants&rsquo; Rights and
              Human Trafficking Clinic have come together in partnership to
              build this resource to provide critical data for impacted
              communities, legal practitioners, activists, researchers, and
              advocacy groups.
            </p>
            <p className={paragraph}>
              This tool draws inspiration from other community-led efforts to
              document ICE activity, such as{" "}
              <a
                href="https://iceout.org"
                target="_blank"
                rel="noopener noreferrer"
                className={inlineLink}
              >
                iceout.org
              </a>{" "}
              and{" "}
              <a
                href="https://ojonc.org"
                target="_blank"
                rel="noopener noreferrer"
                className={inlineLink}
              >
                ojonc.org
              </a>
              , and we&rsquo;re grateful for the work those organizations have
              done before us. With this interactive map, we hope to build a
              database that sheds light on ICE enforcement actions across
              Massachusetts.
            </p>
          </section>

          <section id="purpose" className="flex flex-col gap-4">
            <h2 className={heading}>What is the purpose of our interactive map?</h2>
            <p className={paragraph}>
              This interactive map is built as an educational and archival
              resource to document verified ICE activity over time. In this time
              of uncertainty, our purpose is to improve transparency around ICE
              enforcement activity in Massachusetts.
            </p>
            <p className={paragraph}>
              Our goal is not to provide real-time updates, but to build a
              long-lasting, structured record of ICE enforcement in
              Massachusetts that supports research, legal advocacy, and public
              understanding of how enforcement activity shifts over time. This
              website should not be used as an accurate predictor of future ICE
              enforcement.
            </p>
          </section>

          <section
            id="verified"
            className="flex scroll-mt-24 flex-col gap-3 rounded-2xl bg-surface-warm px-7 py-6 max-md:rounded-xl max-md:px-4 max-md:py-4"
          >
            <h2 className={`${heading} flex flex-wrap items-center gap-3`}>
              <span className="max-md:hidden">
                <VerifiedBadge />
              </span>
              Is all the data in this website verified?
            </h2>
            <p className={paragraph}>
              LUCE operates state-wide and all incidents reported are witnessed
              by trained verifiers. If LUCE verifiers are unable to determine
              confidently if ICE was present, the incident will not be on the
              map.
            </p>
          </section>

          <p
            className="m-0 font-body text-left text-[0.8rem] leading-[1.5] text-fg-muted"
            id="footnote-1"
          >
            <span className="mr-1 align-super text-[0.75em] leading-[0] text-brand-primary">
              1
            </span>
            For more information on immigration enforcement trends in
            Trump&rsquo;s second administration, please read the ACLU&rsquo;s
            report titled{" "}
            <a
              href="https://www.aclu.org/publications/agents-of-chaos-and-cruelty-how-the-trump-administrations-national-deportation-policing-force-has-attacked-american-communities"
              target="_blank"
              rel="noopener noreferrer"
              className={inlineLink}
            >
              <em>Agents of Chaos and Cruelty</em>
            </a>
            , published July 2026.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/"
              className="rounded-lg bg-brand-primary px-5 py-2.5 font-semibold text-white hover:bg-brand-primary-hover"
            >
              Explore the map
            </Link>
            <Link
              href="/data"
              className="rounded-lg border-[1.5px] border-brand-primary bg-white px-5 py-2.5 font-semibold text-brand-primary hover:bg-brand-primary-light"
            >
              Browse the data
            </Link>
          </div>
        </article>
      </div>
    </>
  );
}
