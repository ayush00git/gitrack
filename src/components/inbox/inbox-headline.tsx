import Link from "next/link";
import type { InboxGroup } from "@/lib/inbox/classify";
import type { RepoWall } from "@/lib/inbox/repo-wall";

interface InboxHeadlineProps {
  totals: RepoWall["totals"];
  chosen: InboxGroup | null;
  onChoose: (group: InboxGroup | null) => void;
}

const PHRASE = "mark cursor-pointer text-fg hover:no-underline hover:opacity-85";

/**
 * The whole inbox in one sentence. Each phrase wears the colour its repos have below,
 * so the sentence is the legend, and pressing one shows only those repos.
 */
export function InboxHeadline({ totals, chosen, onChoose }: InboxHeadlineProps) {
  const phrase = (group: InboxGroup, className: string, text: string) => (
    <button
      type="button"
      aria-pressed={chosen === group}
      onClick={() => onChoose(chosen === group ? null : group)}
      className={`${PHRASE} ${className} font-semibold ${chosen && chosen !== group ? "opacity-60" : ""}`}
    >
      {text}
    </button>
  );
  return (
    <p className="mb-10 text-hero font-semibold tracking-tight md:mb-14">
      {phrase("needs_you", "block-needs", totals.needs_you === 1 ? "1 needs you" : `${totals.needs_you || "Nothing"} ${totals.needs_you ? "need" : "needs"} you`)},{" "}
      {phrase("waiting", "block-waiting", `${totals.waiting} waiting`)}
      {totals.draft > 0 && (
        <>
          , {phrase("draft", "bg-block", `${totals.draft} ${totals.draft === 1 ? "draft" : "drafts"}`)}
        </>
      )}
      , and{" "}
      <Link href="/pulls?state=merged" className={`${PHRASE} block-merged`}>
        {totals.merged} merged
      </Link>
      .
    </p>
  );
}
