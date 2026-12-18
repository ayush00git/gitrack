/** Blocks side by side. The ones in the last row grow, so the wall has no hole at its end. */
export function WallGrid({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-4 *:min-w-0 *:grow *:basis-full sm:*:basis-80">{children}</div>;
}
