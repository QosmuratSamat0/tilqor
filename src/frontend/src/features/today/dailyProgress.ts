import type { OwnContribution } from "../../shared/api/client";

const almatyDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Almaty",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function toAlmatyDateKey(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return almatyDateFormatter.format(date);
}

/** Contributions first submitted today; a new version of an old one does not count. */
export function countTodayContributions(
  contributions: OwnContribution[],
  now: Date = new Date()
): number {
  const todayKey = toAlmatyDateKey(now);
  return contributions.filter((contribution) => {
    const firstVersion =
      contribution.versions.find((v) => v.number === 1) ??
      contribution.versions[0];
    const timestamp = firstVersion?.created_at ?? contribution.created_at;
    return toAlmatyDateKey(timestamp) === todayKey;
  }).length;
}

/** Contributions whose latest version was sent back for editing. */
export function countToEdit(contributions: OwnContribution[]): number {
  return contributions.filter((contribution) => {
    const latest = contribution.versions.reduce<
      OwnContribution["versions"][number] | undefined
    >((last, version) => (!last || version.number > last.number ? version : last), undefined);
    return latest?.status === "needs_edit";
  }).length;
}

/** The queue endpoint returns at most this many items. */
export const QUEUE_LIMIT = 20;

export function formatQueueCount(count: number): string {
  return count >= QUEUE_LIMIT ? `${QUEUE_LIMIT}+` : String(count);
}
