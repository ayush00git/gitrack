/** Up to three repos side by side. */
export function WallGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}
