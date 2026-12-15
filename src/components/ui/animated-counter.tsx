import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { countUpValue } from '@/lib/earnDisplay';

interface AnimatedCounterProps {
  value: number;
  duration?: number;
  className?: string;
  formatOptions?: Intl.NumberFormatOptions;
  onAnimationStart?: () => void;
  onAnimationEnd?: () => void;
}

export function AnimatedCounter({ 
  value, 
  duration = 800, 
  className,
  formatOptions = {},
  onAnimationStart,
  onAnimationEnd
}: AnimatedCounterProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const [isAnimating, setIsAnimating] = useState(false);
  const previousValue = useRef(value);
  const animationRef = useRef<number | null>(null);
  // Callbacks are read through refs so a parent redraw never restarts the count.
  const onStartRef = useRef(onAnimationStart);
  const onEndRef = useRef(onAnimationEnd);
  onStartRef.current = onAnimationStart;
  onEndRef.current = onAnimationEnd;

  useEffect(() => {
    // Skip animation on initial mount
    if (previousValue.current === value) {
      setDisplayValue(value);
      return;
    }

    const startValue = previousValue.current;
    const endValue = value;
    const startTime = performance.now();
    
    setIsAnimating(true);
    onStartRef.current?.();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      setDisplayValue(countUpValue(startValue, endValue, elapsed, duration));

      if (elapsed < duration) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        setDisplayValue(endValue);
        setIsAnimating(false);
        previousValue.current = endValue;
        onEndRef.current?.();
      }
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      // A count that is cut short still lands on the value.
      previousValue.current = endValue;
      setDisplayValue(endValue);
      setIsAnimating(false);
    };
  }, [value, duration]);

  // Update ref when value changes without animation (initial mount)
  useEffect(() => {
    if (previousValue.current !== value && !isAnimating) {
      previousValue.current = value;
      setDisplayValue(value);
    }
  }, [value, isAnimating]);

  const formattedValue = displayValue.toLocaleString(undefined, formatOptions);

  return (
    <span 
      className={cn(
        "tabular-nums transition-colors duration-300",
        isAnimating && "text-primary",
        className
      )}
    >
      {formattedValue}
    </span>
  );
}