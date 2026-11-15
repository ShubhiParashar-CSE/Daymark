import React from 'react';

interface CapacityBarProps {
  capacity: number;
  remainingSpots: number;
  showText?: boolean;
}

export const CapacityBar: React.FC<CapacityBarProps> = ({
  capacity,
  remainingSpots,
  showText = true,
}) => {
  const percentage = Math.max(0, Math.min(100, Math.round((remainingSpots / capacity) * 100)));
  const isFull = remainingSpots <= 0;
  const isUrgent = remainingSpots === 1 && capacity > 1;

  // Determine indicator color
  let barColor = 'bg-emerald-500';
  let badgeColor = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';

  if (isFull) {
    barColor = 'bg-stone-400';
    badgeColor = 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400 border-stone-200 dark:border-stone-700';
  } else if (remainingSpots <= 2 || percentage <= 25) {
    barColor = 'bg-amber-600';
    badgeColor = 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border-amber-200 dark:border-amber-800';
  }

  return (
    <div className="w-full space-y-1.5">
      {showText && (
        <div className="flex items-center justify-between text-xs">
          <span className="text-stone-500 dark:text-stone-400 font-medium">Availability</span>
          <span
            className={`px-2 py-0.5 rounded-full font-semibold border text-[11px] ${badgeColor}`}
          >
            {isFull
              ? 'Fully Booked'
              : isUrgent
              ? 'Only 1 spot left!'
              : `${remainingSpots} of ${capacity} spots left`}
          </span>
        </div>
      )}
      <div className="w-full h-1.5 bg-stone-200 dark:bg-stone-800 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-500 rounded-full ${barColor}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
};
