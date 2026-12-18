import {
  CheckCircleFillIcon,
  GitMergeIcon,
  GitPullRequestClosedIcon,
  GitPullRequestIcon,
  IssueClosedIcon,
  IssueOpenedIcon,
} from "@primer/octicons-react";
import { Avatar } from "@primer/react";
import { memo } from "react";
import { AvailabilityNote } from "@/components/lists/item-meta";
import { pluralize } from "@/lib/format";
import { TimeAgo } from "@/components/ui/time-ago";
import type { ContributedRepo } from "@/types/domain";

interface RepoCardProps {
  item: ContributedRepo;
  /** The user's GitHub login, for links to what they opened. */
  login: string;
  isChecked: boolean;
  onToggle: (id: string, isChecked: boolean) => void;
}

/** One repo to tick. The whole card is the checkbox's label. */
export const RepoCard = memo(function RepoCard({ item, login, isChecked, onToggle }: RepoCardProps) {
  const { repo, pullRequests, issues } = item;
  const [owner, name] = repo.nameWithOwner.split("/");
  const counts = [
    { icon: GitPullRequestIcon, className: "text-open", total: pullRequests.open, label: "open pull requests" },
    { icon: GitMergeIcon, className: "text-done", total: pullRequests.merged, label: "merged pull requests" },
    { icon: GitPullRequestClosedIcon, className: "text-closed", total: pullRequests.closed, label: "closed pull requests" },
    { icon: IssueOpenedIcon, className: "text-open", total: issues.open, label: "open issues" },
    { icon: IssueClosedIcon, className: "text-done", total: issues.closed, label: "closed issues" },
  ];
  return (
    <label
      className={`flex h-full min-h-48 cursor-pointer flex-col gap-4 rounded-block p-5 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${isChecked ? "block-ink" : "bg-block hover:bg-hover"}`}
    >
      <span className="flex items-start gap-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-fg-muted">{owner}</span>
          <span className="line-clamp-2 text-lg leading-tight font-semibold tracking-tight [overflow-wrap:anywhere]" title={repo.nameWithOwner}>
            {name}
          </span>
        </span>
        {/* The tick takes the avatar's place. The real checkbox is there for keyboards and screen readers. */}
        <span className="relative flex size-10 shrink-0 items-center justify-center">
          {isChecked ? <CheckCircleFillIcon size={32} className="pop" /> : <Avatar src={item.ownerAvatarUrl} size={40} square alt="" />}
          <input
            type="checkbox"
            className="sr-only"
            checked={isChecked}
            onChange={(event) => onToggle(item.id, event.target.checked)}
          />
        </span>
      </span>
      <span className="mt-auto flex flex-wrap gap-x-3 gap-y-1 text-sm">
        {counts.map(({ icon: CountIcon, className, total, label }) => (
          <span key={label} className="inline-flex items-center gap-1" title={`${total} ${label}`}>
            <CountIcon size={16} className={className} />
            {total.toLocaleString("en")}
            <span className="sr-only"> {label}</span>
          </span>
        ))}
      </span>
      <span className="flex flex-wrap gap-x-3 text-sm text-fg-muted">
        <Contributions item={item} login={login} />
        {item.lastContributionAt && (
          <span>
            Active <TimeAgo date={item.lastContributionAt} />
          </span>
        )}
        <AvailabilityNote isUnavailable={repo.isUnavailable} isArchived={repo.isArchived} />
      </span>
    </label>
  );
});

/** Why the repo is listed, with links to the proof on GitHub. */
function Contributions({ item, login }: Pick<RepoCardProps, "item" | "login">) {
  const { repo, pullRequests, issues } = item;
  const kinds = [
    { path: "pulls", type: "pr", noun: "pull request", total: pullRequests.open + pullRequests.merged + pullRequests.closed },
    { path: "issues", type: "issue", noun: "issue", total: issues.open + issues.closed },
  ].filter(({ total }) => total > 0);
  if (kinds.length === 0) return null;
  return (
    <span className="basis-full">
      You opened{" "}
      {kinds.map(({ path, type, noun, total }, index) => (
        <span key={path}>
          {index > 0 && " and "}
          {repo.isUnavailable ? (
            pluralize(total, noun)
          ) : (
            <a href={`${repo.url}/${path}?q=${encodeURIComponent(`is:${type} author:${login}`)}`} target="_blank" rel="noreferrer" className="underline">
              {pluralize(total, noun)}
              <span className="sr-only"> in {repo.nameWithOwner} (opens GitHub in a new tab)</span>
            </a>
          )}
        </span>
      ))}
    </span>
  );
}
