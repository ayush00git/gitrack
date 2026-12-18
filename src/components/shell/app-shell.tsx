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
          {/* One row on wide screens. Below that, the navigation takes a second row. */}
          <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center gap-x-6 px-4 md:px-6">
            <div className="flex h-12 items-center">
              <Wordmark />
            </div>
            <div className="order-last min-w-0 basis-full lg:order-none lg:flex-1 lg:basis-0">
              <MainNav />
            </div>
            <div className="ml-auto flex h-12 items-center gap-2">
              <SyncControl />
              <CommandPalette />
              <UserMenu user={user} />
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 outline-none md:px-6">
          <SyncNotice />
          {children}
        </main>
        <Footer />
      </div>
    </HydrationBoundary>
  );
}
