"use client";

import type { Icon } from "@primer/octicons-react";
import { AlertIcon } from "@primer/octicons-react";
import { Blankslate } from "@primer/react/experimental";

export function EmptyState({
  icon: EmptyIcon,
  title,
  children,
  action,
}: {
  icon: Icon;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <Blankslate>
      <Blankslate.Visual>
        <EmptyIcon size="medium" />
      </Blankslate.Visual>
      <Blankslate.Heading as="h2">{title}</Blankslate.Heading>
      {children && <Blankslate.Description>{children}</Blankslate.Description>}
      {action}
    </Blankslate>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div role="alert">
      <Blankslate>
        <Blankslate.Visual>
          <AlertIcon size="medium" />
        </Blankslate.Visual>
        <Blankslate.Heading as="h2">This page didn&apos;t load</Blankslate.Heading>
        <Blankslate.Description>{error.message}</Blankslate.Description>
        <Blankslate.PrimaryAction onClick={onRetry}>Try again</Blankslate.PrimaryAction>
      </Blankslate>
    </div>
  );
}
