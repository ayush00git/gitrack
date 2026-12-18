/** The single h1 of a page, set large, with actions on the same line. */
export function PageTitle({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <h1 className="rise min-w-0 text-hero font-semibold tracking-tight text-balance [overflow-wrap:anywhere]">{children}</h1>
      {actions}
    </div>
  );
}
