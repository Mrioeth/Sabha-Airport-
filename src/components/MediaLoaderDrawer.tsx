import { useEffect, useState } from 'react';
import { Box, Film, Image as ImageIcon, RotateCcw, Upload, X } from 'lucide-react';
import {
  COPY,
  Language,
  MEDIA_SLOTS,
  MediaSlotKey,
} from '../config/projectConfig';

export interface CustomMediaEntry {
  url: string;
  fileName: string;
}

interface MediaLoaderDrawerProps {
  open: boolean;
  lang: Language;
  customMedia: Partial<Record<MediaSlotKey, CustomMediaEntry>>;
  onUploadFile: (slot: MediaSlotKey, file: File) => void;
  onResetSlot: (slot: MediaSlotKey) => void;
  onResetAll: () => void;
  onClose: () => void;
}

export function MediaLoaderDrawer({
  open,
  lang,
  customMedia,
  onUploadFile,
  onResetSlot,
  onResetAll,
  onClose,
}: MediaLoaderDrawerProps) {
  const [dragOverSlot, setDragOverSlot] = useState<MediaSlotKey | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const customCount = Object.keys(customMedia).length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-loader-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label={COPY.mediaDrawer.close[lang]}
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm cursor-default"
      />

      {/* Drawer Panel */}
      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-s border-white/15 bg-[#0A101D] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
          <div>
            <h2
              id="media-loader-title"
              className="font-display text-lg font-semibold text-white"
            >
              {COPY.mediaDrawer.title[lang]}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {COPY.mediaDrawer.subtitle[lang]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={COPY.mediaDrawer.close[lang]}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Media Slots List */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {MEDIA_SLOTS.map((slot) => {
            const custom = customMedia[slot.key];
            const isDragged = dragOverSlot === slot.key;
            const statusText = custom
              ? `${COPY.mediaDrawer.loadedBadge[lang]} · ${custom.fileName}`
              : slot.bundledFallback
              ? COPY.mediaDrawer.defaultBadge[lang]
              : COPY.mediaDrawer.awaitingBadge[lang];

            return (
              <div
                key={slot.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverSlot(slot.key);
                }}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverSlot(null);
                  const file = e.dataTransfer.files?.[0];
                  if (file) onUploadFile(slot.key, file);
                }}
                className={`rounded-xl border p-4 transition-colors ${
                  isDragged
                    ? 'border-amber-400 bg-amber-500/10'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {slot.kind === 'video' ? (
                      <Film className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                    ) : slot.kind === 'model' ? (
                      <Box className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {slot.label[lang]}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {slot.description[lang]}
                      </p>
                    </div>
                  </div>
                  {custom && (
                    <button
                      type="button"
                      onClick={() => onResetSlot(slot.key)}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors shrink-0"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>{COPY.mediaDrawer.resetSlot[lang]}</span>
                    </button>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-3">
                  <span
                    className={`text-[11px] font-medium truncate ${
                      custom
                        ? 'text-amber-300'
                        : slot.bundledFallback
                        ? 'text-cyan-300'
                        : 'text-slate-400'
                    }`}
                  >
                    {statusText}
                  </span>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:border-amber-400/60 hover:bg-amber-500/10 transition-colors whitespace-nowrap shrink-0">
                    <Upload className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    <span>{COPY.mediaDrawer.dropHint[lang]}</span>
                    <input
                      type="file"
                      accept={slot.accept}
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          onUploadFile(slot.key, file);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-6 py-4">
          <button
            type="button"
            disabled={customCount === 0}
            onClick={onResetAll}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{COPY.mediaDrawer.resetAll[lang]}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
          >
            {lang === 'ar' ? 'تم' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
