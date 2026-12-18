import Link from "next/link";
import type { InboxGroup } from "@/lib/inbox/classify";
import { stagger } from "@/lib/stagger";
import type { RepoWall } from "@/lib/inbox/repo-wall";
import { MergedPeek } from "./merged-peek";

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
  const phrase = (group: InboxGroup, className: string, text: string, index: number) => (
    <button
      type="button"
      aria-pressed={chosen === group}
      onClick={() => onChoose(chosen === group ? null : group)}
      style={stagger(index)}
      className={`${PHRASE} ${className} font-semibold transition-opacity ${chosen && chosen !== group ? "opacity-60" : ""}`}
    >
      {text}
    </button>
  );
  return (
    <div className="fade mb-10 text-hero font-semibold tracking-tight md:mb-14">
      {phrase("needs_you", "block-needs swipe", totals.needs_you === 1 ? "1 needs you" : `${totals.needs_you || "Nothing"} ${totals.needs_you ? "need" : "needs"} you`, 0)},{" "}
      {phrase("waiting", "block-waiting swipe", `${totals.waiting} waiting`, 1)}
      {totals.draft > 0 && (
        <>
          , {phrase("draft", "bg-block", `${totals.draft} ${totals.draft === 1 ? "draft" : "drafts"}`, 2)}
        </>
      )}
      , and{" "}
      <MergedPeek total={totals.merged}>
        <Link href="/pulls?state=merged" style={stagger(2)} className={`${PHRASE} block-merged swipe`}>
          {totals.merged} merged
        </Link>
      </MergedPeek>
      .
    </div>
  );
}
