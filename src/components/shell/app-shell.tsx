import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { Footer } from "./footer";
import { MainNav } from "./main-nav";
import { UserMenu } from "./user-menu";
import { Wordmark } from "./wordmark";
import { CommandPalette } from "@/components/palette/command-palette";
import { SyncControl } from "@/components/sync/sync-control";
import { SyncNotice } from "@/components/sync/sync-notice";
import { getUserData } from "@/lib/data";
import { queryKeys } from "@/lib/query/keys";
import type { CurrentUser } from "@/types/domain";

export async function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  // With the status in the first paint, sync notices don't push the page down later.
  const queryClient = new QueryClient();
  await queryClient.prefetchQuery({
    queryKey: queryKeys.sync,
    queryFn: () => getUserData(user.id).getSyncStatus(),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only z-10 rounded-md bg-canvas px-3 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <header className="border-b border-line-muted bg-inset">
          <div className="mx-auto w-full max-w-[1280px] px-4 md:px-6">
            <div className="flex h-16 items-center justify-between gap-4">
              <Wordmark />
              <div className="flex items-center gap-2 sm:gap-4">
                <SyncControl />
                <CommandPalette />
                <UserMenu user={user} />
              </div>
            </div>
            <MainNav />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 outline-none md:px-6">
          <SyncNotice />
          {children}
        </main>
        <Footer />
      </div>
    </HydrationBoundary>
  );
}
