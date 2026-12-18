import Link from "next/link";

export function Wordmark() {
  return (
    <Link
      href="/"
      className="font-mono text-base font-semibold tracking-tight text-fg hover:no-underline"
    >
      gitrack
    </Link>
  );
}
