// Class strings shared by the report and uploader forms (FormComponent,
// SightingFormComponent, BulkUploadComponent, POITableComponent,
// FlockTableComponent).

const header =
  "flex items-center justify-between rounded-t-lg border-b border-surface-muted bg-brand-primary px-5 py-3 font-bold text-white";

export const formStyles = {
  container: "mx-auto flex h-full w-[60%] flex-col items-center justify-center max-md:w-[85%]",
  // Header sits flush at the top, so only the bottom corners are rounded and
  // overflow is clipped to keep it inside.
  wrapper:
    "flex w-full flex-col gap-4 overflow-hidden rounded-b-lg border border-surface-muted bg-white pt-0 shadow-md",
  header: `${header} text-[1.2rem]`,
  // The header in its larger, title-sized variant.
  headerTitle: `${header} text-[2rem]`,
  content: "px-5 pt-0 pb-5",
  fieldTitle: "text-[1.1rem] font-bold text-brand-primary",
  buttonBox: "w-full text-center",
  button:
    "m-4 w-fit cursor-pointer rounded-2xl px-8 pt-0 pb-[5px] border-2 border-brand-primary bg-brand-primary text-2xl font-bold text-white transition-colors duration-200 ease-[ease] hover:bg-white hover:text-brand-primary",
};
