import React, { useState } from 'react';
import { Camera, Download, Grid, X } from 'lucide-react';

interface PhotoCaptureOverlayProps {
  dofBlur: number;
  onDofBlurChange: (val: number) => void;
  onCapture: () => string | null;
  onExit: () => void;
}

export const PhotoCaptureOverlay: React.FC<PhotoCaptureOverlayProps> = ({
  dofBlur,
  onDofBlurChange,
  onCapture,
  onExit,
}) => {
  const [showGrid, setShowGrid] = useState(true);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);

  const handleSnap = () => {
    setFlash(true);
    setTimeout(() => setFlash(false), 160);
    const dataUrl = onCapture();
    if (dataUrl) {
      setCapturedUrl(dataUrl);
    }
  };

  const handleDownload = () => {
    if (!capturedUrl) return;
    const link = document.createElement('a');
    link.href = capturedUrl;
    link.download = `camara-ressonancia-${Date.now()}.png`;
    link.click();
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none select-none">
      {/* Subtle optical viewfinder rule-of-thirds guides */}
      {showGrid && (
        <div className="absolute inset-6 border border-white/15 pointer-events-none">
          <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/10" />
          <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/10" />
          <div className="absolute top-1/3 left-0 right-0 h-px bg-white/10" />
          <div className="absolute top-2/3 left-0 right-0 h-px bg-white/10" />
        </div>
      )}

      {/* Shutter flash */}
      {flash && <div className="absolute inset-0 bg-white/30 transition-opacity duration-150" />}

      {/* Compact photo lens bar */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#0e1014]/92 border border-white/12 shadow-2xl">
        <div className="flex items-center gap-2">
          <label htmlFor="dof-slider" className="text-xs text-[#c7c2b8] whitespace-nowrap">
            Desfoque Óptico (DoF)
          </label>
          <input
            id="dof-slider"
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={dofBlur}
            onChange={(e) => onDofBlurChange(Number(e.target.value))}
            className="studio-slider w-24"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowGrid((g) => !g)}
          title="Alternar grade de composição"
          className={`p-2 rounded-lg transition-colors ${
            showGrid ? 'bg-white/14 text-[#f2eee7]' : 'text-[#9f9a90] hover:text-[#f2eee7]'
          }`}
        >
          <Grid className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleSnap}
          className="px-4 py-2 rounded-lg bg-[#e3a857] hover:bg-[#eeb769] text-[#111215] text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>Capturar</span>
        </button>

        <button
          type="button"
          onClick={onExit}
          aria-label="Sair do modo foto"
          className="px-2.5 py-2 rounded-lg text-xs text-[#b5b0a6] hover:text-[#f2eee7] hover:bg-white/8 flex items-center gap-1 transition-colors"
        >
          <X className="w-4 h-4" />
          <span>Sair</span>
        </button>
      </div>

      {/* Captured preview card */}
      {capturedUrl && (
        <div className="fixed top-5 right-5 pointer-events-auto w-64 rounded-xl bg-[#0e1014]/95 border border-white/14 shadow-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[#e5e1d8]">
            <span className="font-medium">Captura Pronta</span>
            <button
              type="button"
              onClick={() => setCapturedUrl(null)}
              className="p-1 rounded hover:bg-white/10 text-[#a5a096]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <img
            src={capturedUrl}
            alt="Captura fotográfica do estúdio acústico 3D"
            className="w-full aspect-video object-cover rounded-lg border border-white/10"
          />
          <button
            type="button"
            onClick={handleDownload}
            className="w-full py-1.5 px-3 rounded-lg bg-[#e3a857] text-[#111215] text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-[#eeb769] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar PNG</span>
          </button>
        </div>
      )}
    </div>
  );
};
