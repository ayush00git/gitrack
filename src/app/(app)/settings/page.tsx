import { Avatar } from "@primer/react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DeleteAccount } from "./delete-account";
import { PageTitle } from "@/components/ui/page-title";
import { getCurrentUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Account" };

const STORED = [
  "Your GitHub profile: account number, username, name and picture address.",
  "Your pull requests and issues in public repositories: title, link, dates, status, reviews, checks and linked items.",
  "The public repositories you opened something in: name, counts, your latest merged pull requests, and whether you chose them.",
  "Your profile card settings. The card is public only while you have it switched on.",
  "Who last commented on or reviewed your open pull requests, and when. Not what they wrote.",
  "Your GitHub access token, encrypted. It can read your profile and public data, and can't change anything on GitHub.",
];

export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/");

  return (
    <>
      <PageTitle>Account</PageTitle>
      <div className="max-w-[640px] space-y-8">
        <section aria-labelledby="signed-in">
          <h2 id="signed-in" className="mb-2 text-base font-semibold">
            Signed in as
          </h2>
          <div className="flex items-center gap-3">
            <Avatar src={user.avatarUrl} size={40} alt="" />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              {user.name && <p className="text-sm font-semibold">{user.name}</p>}
              <a href={`https://github.com/${user.login}`} className="text-sm">
                {user.login}
              </a>
            </div>
          </div>
        </section>

        <section aria-labelledby="stored">
          <h2 id="stored" className="mb-2 text-base font-semibold">
            What gitrack stores
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {STORED.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <DeleteAccount />
      </div>
    </>
  );
}
