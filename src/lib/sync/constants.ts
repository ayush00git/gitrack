/** A running sync that hasn't written a heartbeat for this long is dead, and another may take over. */
export const STALE_HEARTBEAT_SECONDS = 120;
/** Automatic syncs are skipped when the last one was more recent than this. */
export const AUTO_SYNC_AFTER_MS = 5 * 60_000;
/** How far back a first import goes, and how much further each "load older" does. */
export const HISTORY_MONTHS = 3;
/** A profile card that is viewed refreshes its numbers when they are older than this. */
export const CARD_REFRESH_HOURS = 23;
