"use client";

import { Banner, Button, ConfirmationDialog, Link } from "@primer/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { apiFetch } from "@/lib/api/client";

/** A full page load, unlike router.push(), leaves nothing of the deleted account in memory. */
function leaveApp() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- for the reason above
  window.location.assign("/");
}

export function DeleteAccount() {
  const [isConfirming, setIsConfirming] = useState(false);
  const deletion = useMutation({
    mutationFn: () => apiFetch<{ grantRevoked: boolean }>("/api/account", { method: "DELETE" }),
    onSuccess: ({ grantRevoked }) => {
      if (grantRevoked) leaveApp();
      else setIsConfirming(false);
    },
  });

  if (deletion.data && !deletion.data.grantRevoked) {
    return (
      <div role="alert">
        <Banner
          variant="warning"
          title="Your account was deleted, but GitHub still lists gitrack"
          description={
            <>
              Everything gitrack stored about you is gone. GitHub didn&apos;t confirm that gitrack&apos;s access was
              removed, so check it yourself in{" "}
              <Link inline href="https://github.com/settings/applications">
                your authorized OAuth apps
              </Link>
              .
            </>
          }
          primaryAction={
            <Banner.PrimaryAction onClick={leaveApp}>Go to the start page</Banner.PrimaryAction>
          }
        />
      </div>
    );
  }

  return (
    <section aria-labelledby="delete-account">
      <h2 id="delete-account" className="mb-2 text-base font-semibold">
        Delete account
      </h2>
      <p className="mb-3 text-sm">
        Deletes everything listed above and removes gitrack&apos;s access to your GitHub account. Nothing on GitHub
        itself changes.
      </p>
      <Button variant="danger" onClick={() => setIsConfirming(true)}>
        Delete account
      </Button>
      {isConfirming && (
        <ConfirmationDialog
          title="Delete your gitrack account?"
          confirmButtonContent="Delete account"
          confirmButtonType="danger"
          confirmButtonLoading={deletion.isPending || deletion.data?.grantRevoked}
          onClose={(gesture) => {
            if (gesture === "confirm") {
              deletion.mutate();
            } else if (!deletion.isPending) {
              deletion.reset();
              setIsConfirming(false);
            }
          }}
        >
          This deletes your synced pull requests and issues right away and can&apos;t be undone. You can sign in again
          later to start over.
          {deletion.error && (
            <p role="alert" className="mt-3 text-danger">
              {deletion.error.message}
            </p>
          )}
        </ConfirmationDialog>
      )}
    </section>
  );
}
