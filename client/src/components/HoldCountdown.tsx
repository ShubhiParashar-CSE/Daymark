import React, { useState, useEffect, useRef } from 'react';
import { Timer, AlertTriangle } from 'lucide-react';

interface HoldCountdownProps {
  holdSecondsRemaining: number;
  fetchedAt: number;
  onExpire?: () => void;
  compact?: boolean;
}

export const HoldCountdown: React.FC<HoldCountdownProps> = ({
  holdSecondsRemaining,
  fetchedAt,
  onExpire,
  compact = false,
}) => {
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    return Math.max(0, holdSecondsRemaining - Math.floor((Date.now() - fetchedAt) / 1000));
  });

  useEffect(() => {
    let hasExpired = false;
    let interval: ReturnType<typeof setInterval>;
    const updateCountdown = () => {
      const diff = holdSecondsRemaining - Math.floor((Date.now() - fetchedAt) / 1000);
      if (diff <= 0) {
        setSecondsLeft(0);
        if (!hasExpired) {
          hasExpired = true;
          clearInterval(interval);
          onExpireRef.current?.();
        }
      } else {
        setSecondsLeft(diff);
      }
    };
    interval = setInterval(updateCountdown, 1000);
    updateCountdown();

    return () => clearInterval(interval);
  }, [holdSecondsRemaining, fetchedAt]);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const isExpiringSoon = secondsLeft > 0 && secondsLeft < 120; // under 2 mins
  const isExpired = secondsLeft === 0;

  if (isExpired) {
    return (
      <div role="status" aria-live="polite" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-800">
        <AlertTriangle className="w-3.5 h-3.5" />
        <span>Hold Expired</span>
      </div>
    );
  }

  return (
    <div
      role="timer"
      aria-live="off"
      aria-label={`Hold expires in ${minutes} minutes ${seconds} seconds`}
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
        isExpiringSoon
          ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
          : 'bg-brand-100 text-stone-900 border-brand-200 dark:bg-brand-100/20 dark:text-brand-200 dark:border-brand-800/60'
      }`}
    >
      <Timer className="w-3.5 h-3.5 shrink-0 text-brand-700 dark:text-brand-400" />
      <span>
        {compact ? '' : 'Hold expires in: '}
        <strong className="font-bold tabular-nums">
          {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
        </strong>
      </span>
    </div>
  );
};
