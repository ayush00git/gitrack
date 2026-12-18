import { GitMergeIcon, RepoIcon } from "@primer/octicons-react";
import Link from "next/link";
import { Section } from "@/components/ui/section";
import { TimeAgo } from "@/components/ui/time-ago";
import { repoPath } from "@/lib/filters/repo-path";
import type { InboxData } from "@/types/domain";

/** What got merged, and a way into each repo. Quieter than the groups beside it. */
export function InboxAside({ recentlyMerged, activeRepos }: Pick<InboxData, "recentlyMerged" | "activeRepos">) {
  return (
    <>
      <Section title="Recently merged" more={{ href: "/pulls?state=merged", label: "View all" }}>
        {recentlyMerged.length > 0 ? (
          <ul className="-mx-2">
            {recentlyMerged.map((item) => (
              <li key={item.id}>
                <a href={item.url} className="flex gap-2 rounded-md px-2 py-1.5 text-fg hover:bg-hover hover:no-underline">
                  <span className="flex h-[21px] shrink-0 items-center text-done">
                    <GitMergeIcon aria-label="Merged" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm" title={item.title}>
                      {item.title}
                    </span>
                    <span className="flex gap-2 text-xs text-fg-muted">
                      <span className="truncate">
                        {item.repo.nameWithOwner} #{item.number}
                      </span>
                      <TimeAgo date={item.mergedAt ?? item.updatedAt} className="shrink-0" />
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">Nothing merged yet.</p>
        )}
      </Section>

      {activeRepos.length > 0 && (
        <Section title="Active repositories" more={{ href: "/repositories", label: "View all" }}>
          <ul className="-mx-2">
            {activeRepos.map(({ id, repo, pullRequests, issues }) => (
              <li key={id}>
                <Link
                  href={repoPath(repo.nameWithOwner)}
                  prefetch={false}
                  className="flex h-8 items-center gap-2 rounded-md px-2 text-fg hover:bg-hover hover:no-underline"
                >
                  <RepoIcon className="shrink-0 text-fg-muted" />
                  <span className="min-w-0 flex-1 truncate" title={repo.nameWithOwner}>
                    {repo.nameWithOwner}
                  </span>
                  <span className="shrink-0 text-xs text-fg-muted">{pullRequests.open + issues.open} open</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
