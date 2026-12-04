// Class strings shared by the sign-up, sign-in and verify-email pages: a
// centred white card with labelled fields and a full-width button, per the
// Figma auth frames.
export const loginStyles = {
  // Phones drop the card and use the page itself (Figma "Updated mobile").
  formContainer:
    "mx-auto flex w-full flex-col items-center px-4 pt-16 pb-12 max-md:px-0 max-md:pt-2",
  wrapper:
    "box-border flex w-full max-w-115 flex-col rounded-2xl border border-surface-muted bg-white shadow-[0_4px_20px_rgba(81,31,114,0.08)] max-md:max-w-none max-md:rounded-none max-md:border-0 max-md:shadow-none",
  content: "flex flex-col gap-4 px-9 py-9 max-md:px-5 max-md:py-5",
  title: "m-0 text-[2rem] font-bold text-brand-primary",
  subtitle: "-mt-2 m-0 font-body text-sm text-fg-muted max-md:hidden",
  label: "flex flex-col gap-1.5 text-sm font-bold text-fg",
  input:
    "box-border w-full rounded-lg border border-line/50 bg-white px-3.5 py-2.5 font-body text-[0.95rem] font-normal text-fg focus:border-brand-primary focus:shadow-[0_0_0_3px_rgba(81,31,114,0.12)] focus:outline-none",
  hint: "font-body text-xs font-normal text-fg-muted",
  // Kept for verify-email, which still centres its heading and button.
  buttonBox: "flex w-full flex-col items-center justify-center text-center",
  button:
    "w-full cursor-pointer rounded-lg py-3 text-base font-bold text-white",
  linkText: "text-center font-body text-sm text-fg",
  error: "m-0 rounded-lg bg-red-50 px-3 py-2 font-body text-sm text-red-700",
};
