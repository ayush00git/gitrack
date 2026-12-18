import Link from "next/link";
import type { InboxGroup } from "@/lib/inbox/classify";
import type { RepoWall } from "@/lib/inbox/repo-wall";

const BOX = "flex flex-col items-start rounded-lg px-4 py-3 text-left";
const NUMBER = "text-xl font-semibold tabular-nums";

interface InboxHeadlineProps {
  totals: RepoWall["totals"];
  chosen: InboxGroup | null;
  onChoose: (group: InboxGroup | null) => void;
}

/** The answer to "what needs me, what am I waiting on, what got merged?" Each number filters the repos below. */
export function InboxHeadline({ totals, chosen, onChoose }: InboxHeadlineProps) {
  const groups: { group: InboxGroup; label: string }[] = [
    { group: "needs_you", label: totals.needs_you === 1 ? "needs you" : "need you" },
    { group: "waiting", label: "waiting on others" },
    { group: "draft", label: totals.draft === 1 ? "draft" : "drafts" },
  ];
  return (
    <div className="-mx-4 mb-6 grid grid-cols-2 gap-y-1 md:flex md:gap-4">
      {groups.map(({ group, label }) => (
        <button
          key={group}
          type="button"
          aria-pressed={chosen === group}
          onClick={() => onChoose(chosen === group ? null : group)}
          className={`${BOX} cursor-pointer bg-transparent hover:bg-hover aria-pressed:bg-accent-muted`}
        >
          <span className={NUMBER}>{totals[group]}</span>
          <span className="text-sm text-fg-muted">{label}</span>
        </button>
      ))}
      <Link href="/pulls?state=merged" className={`${BOX} text-fg hover:bg-hover hover:no-underline`}>
        <span className={NUMBER}>{totals.merged}</span>
        <span className="text-sm text-fg-muted">merged</span>
      </Link>
    </div>
  );
}
