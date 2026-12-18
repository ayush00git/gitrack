import {
  GitMergeIcon,
  GitPullRequestClosedIcon,
  GitPullRequestIcon,
  IssueClosedIcon,
  IssueOpenedIcon,
} from "@primer/octicons-react";
import { Avatar, Checkbox } from "@primer/react";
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
    <label className="flex h-full cursor-pointer flex-col gap-3 rounded-lg border border-line p-4 hover:bg-hover has-[:checked]:border-line-accent has-[:checked]:bg-accent-muted has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
      <span className="flex items-start gap-3">
        <Avatar src={item.ownerAvatarUrl} size={32} square alt="" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-fg-muted">{owner}</span>
          <span className="block truncate text-base font-semibold" title={repo.nameWithOwner}>
            {name}
          </span>
        </span>
        <Checkbox checked={isChecked} onChange={(event) => onToggle(item.id, event.target.checked)} />
      </span>
      <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-muted">
        {counts.map(({ icon: CountIcon, className, total, label }) => (
          <span key={label} className="inline-flex items-center gap-1" title={`${total} ${label}`}>
            <CountIcon size={14} className={className} />
            {total.toLocaleString("en")}
            <span className="sr-only"> {label}</span>
          </span>
        ))}
      </span>
      <span className="mt-auto flex flex-wrap gap-x-3 text-xs text-fg-muted">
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
            <a href={`${repo.url}/${path}?q=${encodeURIComponent(`is:${type} author:${login}`)}`} target="_blank" rel="noreferrer">
              {pluralize(total, noun)}
              <span className="sr-only"> in {repo.nameWithOwner} (opens GitHub in a new tab)</span>
            </a>
          )}
        </span>
      ))}
    </span>
  );
}
