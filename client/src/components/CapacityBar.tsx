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
  const takenSpots = Math.max(0, capacity - remainingSpots);
  const availableText = isFull
    ? 'Fully booked'
    : capacity === 1
    ? '1 spot left'
    : `${remainingSpots} of ${capacity} spots left`;

  return (
    <div className="w-full space-y-2" aria-label={availableText}>
      {showText && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-stone-500 dark:text-stone-400 font-medium">Availability</span>
          <span className={`font-semibold ${isFull ? 'text-stone-500' : 'text-stone-800 dark:text-stone-200'}`}>
            {availableText}
          </span>
        </div>
      )}
      {capacity <= 24 ? (
        <div className="flex flex-wrap gap-1" role="img" aria-label={`${takenSpots} taken, ${remainingSpots} available`}>
          {Array.from({ length: capacity }, (_, index) => {
            const taken = index < takenSpots;
            return (
              <span
                key={index}
                className={`h-3 w-3 rounded-[4px] transition-colors duration-200 ${
                  taken
                    ? 'bg-stone-900 dark:bg-stone-700'
                    : 'bg-brand-100 border border-brand-600 dark:bg-brand-100 dark:border-brand-500'
                }`}
              />
            );
          })}
        </div>
      ) : (
        <div className="w-full h-2 bg-surface-200 dark:bg-surface-800 rounded-full overflow-hidden" role="img" aria-label={`${percentage}% capacity remaining`}>
          <div className="h-full bg-brand-600 transition-all duration-500 rounded-full" style={{ width: `${percentage}%` }} />
        </div>
      )}
    </div>
  );
};
