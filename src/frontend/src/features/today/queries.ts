import { useQuery } from "@tanstack/react-query";
import { api } from "../../shared/api/client";
import { queryKeys } from "../../shared/api/queryKeys";
import { useAuth } from "../auth/AuthContext";
import { canReview } from "../auth/roles";

/** The signed-in user's contributions; not requested for visitors. */
export function useOwnContributions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.contributions.me,
    queryFn: () => api.contributions.me(),
    enabled: Boolean(user),
  });
}

/** The review queue; not requested for people who cannot review. */
export function useReviewQueue() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.reviews.queue,
    queryFn: () => api.reviews.queue(),
    enabled: canReview(user),
  });
}
