import React, { useId } from 'react';

/**
 * Tool icons in the brand style: thin line art with the logo's rainbow running across the stroke
 * (red → orange → yellow → green → blue → violet). They work on light and dark backgrounds alike.
 */

const RAINBOW = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#60a5fa', '#a78bfa'];

type IconProps = { size?: number; className?: string; title?: string };

const Frame: React.FC<IconProps & { children: (stroke: string) => React.ReactNode }> = ({ size = 20, className, title, children }) => {
  const id = useId().replace(/:/g, '');
  const stroke = `url(#rb-${id})`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id={`rb-${id}`} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          {RAINBOW.map((c, i) => (
            <stop key={c} offset={i / (RAINBOW.length - 1)} stopColor={c} />
          ))}
        </linearGradient>
      </defs>
      <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {children(stroke)}
      </g>
    </svg>
  );
};

/** Scan to text: a scanner's corner brackets around lines of text */
export const OcrIcon: React.FC<IconProps> = (p) => (
  <Frame {...p}>
    {() => (
      <>
        <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
        <path d="M7.5 8.5h9M7.5 12h9M7.5 15.5h5.5" />
      </>
    )}
  </Frame>
);

/** Merge PDFs: two pages flowing into one */
export const MergePdfIcon: React.FC<IconProps> = (p) => (
  <Frame {...p}>
    {() => (
      <>
        <rect x="2.5" y="3" width="7" height="8" rx="1.5" />
        <rect x="2.5" y="13" width="7" height="8" rx="1.5" />
        <path d="M9.5 7h2.5a2 2 0 0 1 2 2v1.5M9.5 17h2.5a2 2 0 0 0 2-2v-1.5" />
        <rect x="14.5" y="7.5" width="7" height="9" rx="1.5" />
        <path d="M16.8 10.8h2.4M16.8 13.2h2.4" />
      </>
    )}
  </Frame>
);

/** Split PDF: one page cut along a dashed line into two */
export const SplitPdfIcon: React.FC<IconProps> = (p) => (
  <Frame {...p}>
    {() => (
      <>
        <path d="M6 9.5V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5v5" />
        <path d="M6 14.5v5A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5v-5" />
        <path d="M2.5 12h2M7 12h2M11.5 12h2M16 12h2M20 12h1.5" />
        <path d="M9 6.5h6M9 17.5h6" />
      </>
    )}
  </Frame>
);

/** Scientific calculator: a calculator with a display and keys */
export const CalculatorIcon: React.FC<IconProps> = (p) => (
  <Frame {...p}>
    {() => (
      <>
        <rect x="4.5" y="2.5" width="15" height="19" rx="2.5" />
        <rect x="7.5" y="5.5" width="9" height="4" rx="1" />
        <path d="M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01M8 19h.01M12 19h.01" strokeWidth="2.2" />
        <path d="M16 15.5v4" />
      </>
    )}
  </Frame>
);

/** Flashcards: a card with a turned-over card behind it */
export const FlashcardsIcon: React.FC<IconProps> = (p) => (
  <Frame {...p}>
    {() => (
      <>
        <path d="M7 5.5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-.5" />
        <rect x="3" y="7.5" width="15" height="13" rx="2" />
        <path d="M7 12.5h7M7 16h4.5" />
      </>
    )}
  </Frame>
);
