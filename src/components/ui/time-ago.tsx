"use client";

import { formatRelativeTime } from "@/lib/format";

/** Relative time with the exact time on hover. */
export function TimeAgo({ date, className }: { date: string; className?: string }) {
  return (
    <time
      dateTime={date}
      title={new Date(date).toLocaleString()}
      className={className}
      // Server and browser differ in clock and time zone.
      suppressHydrationWarning
    >
      {formatRelativeTime(date)}
    </time>
  );
}
