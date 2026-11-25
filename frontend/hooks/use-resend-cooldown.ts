'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * Counts down after an email is sent. The resend button is disabled until it
 * reaches zero, which keeps users from burning through Supabase's email
 * allowance (the built-in service allows only a couple of sends per hour for
 * the whole project) by tapping "Resend" repeatedly.
 */
export function useResendCooldown(seconds = 60) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => {
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  const start = useCallback(() => setRemaining(seconds), [seconds]);

  return { remaining, start, coolingDown: remaining > 0 };
}
