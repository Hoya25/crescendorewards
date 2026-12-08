import { NCTRWordmark } from '@/components/brand/NCTRLogos';

/**
 * The official wordmark set inline with text. NCTR marks are not set in type.
 * Sized to the surrounding text unless a pixel height is given.
 */
export function InlineWordmark({ fill, height }: { fill: string; height?: number }) {
  return (
    <NCTRWordmark
      fill={fill}
      aria-label="NCTR"
      style={{
        display: 'inline-block',
        height: height ? `${height}px` : '0.72em',
        width: 'auto',
        verticalAlign: height ? '-0.12em' : 'baseline',
      }}
    />
  );
}
