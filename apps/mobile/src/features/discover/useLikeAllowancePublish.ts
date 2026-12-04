import { useEffect } from 'react';
import { publishLikeAllowance } from '../profile/likeAllowance';

/** The Profile tab shows today's likes left; Discover is the one place that learns it. */
export function useLikeAllowancePublish(
  userId: string | undefined,
  status: string,
  remainingPicks: number,
  dailyLimit: number,
) {
  useEffect(() => {
    if (userId && status === 'ready' && dailyLimit > 0) {
      publishLikeAllowance({ userId, remaining: remainingPicks, limit: dailyLimit });
    }
  }, [userId, status, remainingPicks, dailyLimit]);
}
