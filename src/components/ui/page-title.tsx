/** The single h1 of a page. */
export function PageTitle({ children, description }: { children: React.ReactNode; description?: React.ReactNode }) {
  return (
    <div className="mb-4">
      <h1 className="text-lg font-semibold">{children}</h1>
      {description && <p className="text-sm text-fg-muted">{description}</p>}
    </div>
  );
}
