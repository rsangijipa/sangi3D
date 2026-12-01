import React from 'react';
import { PinwheelStyle } from '../types/meadow';

interface PinwheelGlyphProps {
  styleId: PinwheelStyle;
  className?: string;
}

/** Intuitive handcrafted SVG icons for each pinwheel shape so kids recognize styles at a glance */
export const PinwheelGlyph: React.FC<PinwheelGlyphProps> = ({ styleId, className = 'w-5 h-5' }) => {
  switch (styleId) {
    case 'classic':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 12L12 3C15.5 3 18 5.5 18 8.5L12 12Z" fill="currentColor" opacity="0.92" />
          <path d="M12 12L21 12C21 15.5 18.5 18 15.5 18L12 12Z" fill="currentColor" opacity="0.65" />
          <path d="M12 12L12 21C8.5 21 6 18.5 6 15.5L12 12Z" fill="currentColor" opacity="0.92" />
          <path d="M12 12L3 12C3 8.5 5.5 6 8.5 6L12 12Z" fill="currentColor" opacity="0.65" />
          <circle cx="12" cy="12" r="2.2" fill="#fbf9f4" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'tulip':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {[0, 60, 120, 180, 240, 300].map((deg, idx) => (
            <ellipse
              key={deg}
              cx="12"
              cy="6.6"
              rx="2.6"
              ry="4.5"
              transform={`rotate(${deg} 12 12)`}
              fill="currentColor"
              opacity={idx % 2 === 0 ? 0.92 : 0.62}
            />
          ))}
          <circle cx="12" cy="12" r="2.4" fill="#fbf9f4" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case 'sunburst':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, idx) => (
            <path
              key={deg}
              d="M12 11L10.6 4.2L12 2.4L13.4 4.2Z"
              transform={`rotate(${deg} 12 12)`}
              fill="currentColor"
              opacity={idx % 2 === 0 ? 0.95 : 0.65}
            />
          ))}
          <circle cx="12" cy="12" r="3" fill="currentColor" />
        </svg>
      );
    case 'windmill':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {[0, 90, 180, 270].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 12 12)`}>
              <line x1="12" y1="12" x2="12" y2="3" stroke="currentColor" strokeWidth="1.7" />
              <rect x="12" y="3.5" width="4.4" height="6.2" rx="1" fill="currentColor" opacity="0.72" />
            </g>
          ))}
          <circle cx="12" cy="12" r="2.1" fill="currentColor" />
        </svg>
      );
    case 'origami':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {[0, 72, 144, 216, 288].map((deg, idx) => (
            <polygon
              key={deg}
              points="12,12 9.4,7.5 12,2.6 14.6,7.5"
              transform={`rotate(${deg} 12 12)`}
              fill="currentColor"
              opacity={idx % 2 === 0 ? 0.92 : 0.64}
            />
          ))}
          <circle cx="12" cy="12" r="2" fill="#fbf9f4" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case 'double':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {[30, 90, 150, 210, 270, 330].map((deg) => (
            <ellipse
              key={`b-${deg}`}
              cx="12"
              cy="5.5"
              rx="2.1"
              ry="4.2"
              transform={`rotate(${deg} 12 12)`}
              fill="currentColor"
              opacity="0.38"
            />
          ))}
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <ellipse
              key={`f-${deg}`}
              cx="12"
              cy="7.5"
              rx="2.0"
              ry="3.2"
              transform={`rotate(${deg} 12 12)`}
              fill="currentColor"
              opacity="0.95"
            />
          ))}
          <circle cx="12" cy="12" r="2.1" fill="#fbf9f4" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
  }
};
