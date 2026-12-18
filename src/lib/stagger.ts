/** Waiting longer than this for the last item would feel slow. */
const MAX_STEPS = 10;

/** Position in a group whose items arrive one after another. See `.rise` in globals.css. */
export function stagger(index: number): React.CSSProperties {
  return { "--i": Math.min(index, MAX_STEPS) } as React.CSSProperties;
}
