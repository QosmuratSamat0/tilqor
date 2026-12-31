import type { CurrentUser } from "../../shared/api/client";

/** Reviewers, moderators and administrators can open the review queue. */
export function canReview(user: CurrentUser | null): boolean {
  return (
    user?.role === "reviewer" || user?.role === "moderator" || user?.role === "admin"
  );
}
