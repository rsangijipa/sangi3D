import React from 'react';
import { Waves } from 'lucide-react';

interface LoadingOverlayProps {
  progress: number;
  message: string;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ progress, message }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#d9eef6] via-[#f2e8d6] to-[#e5d2b3] px-6 text-[#1d2c35]"
    >
      <div className="flex w-full max-w-sm flex-col items-center text-center">
        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0d7c85]/12 text-[#0d7c85]">
          <Waves className="h-8 w-8" aria-hidden="true" />
        </div>
        <h2 className="font-display text-2xl font-semibold tracking-tight">Enseada Serena</h2>
        <p className="mt-2 text-sm font-medium text-[#4e606b]">
          {message || 'Preparando a enseada…'}
        </p>

        <div className="mt-6 h-2 w-full overflow-hidden rounded-full bg-[#1d2c35]/12">
          <div
            className="h-full rounded-full bg-[#0d7c85] transition-all duration-300"
            style={{ width: `${Math.max(8, Math.min(100, progress))}%` }}
          />
        </div>
      </div>
    </div>
  );
};
