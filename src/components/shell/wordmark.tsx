import Link from "next/link";

/** The three states a pull request can be in here, stacked into a mark. */
export function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-fg hover:no-underline">
      <span aria-hidden className="flex flex-col gap-[3px]">
        <span className="h-[5px] w-5 rounded-full bg-needs" />
        <span className="h-[5px] w-3.5 rounded-full bg-waiting" />
        <span className="h-[5px] w-2 rounded-full bg-merged" />
      </span>
      gitrack
    </Link>
  );
}
