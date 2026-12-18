/** The single h1 of a page, with actions on the same line. */
export function PageTitle({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h1 className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">{children}</h1>
      {actions}
    </div>
  );
}
