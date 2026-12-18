import { Download, FileText, Loader2, Maximize2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchAttachmentDataUrl, formatFileSize } from '../lib/media';

interface AttachmentViewerProps {
  conversationId: string;
  attachmentId: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  isOwn?: boolean;
}

export function AttachmentViewer({
  conversationId,
  attachmentId,
  fileName = 'Attachment',
  mimeType = 'application/octet-stream',
  fileSize,
  isOwn = false,
}: AttachmentViewerProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);

    fetchAttachmentDataUrl(conversationId, attachmentId)
      .then((res) => {
        if (cancelled) return;
        if (res?.dataUrl) {
          setDataUrl(res.dataUrl);
        } else {
          setError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [conversationId, attachmentId]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-2 px-3 rounded-xl bg-black/10 dark:bg-white/5 text-xs">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>Loading {fileName}...</span>
      </div>
    );
  }

  if (error || !dataUrl) {
    return (
      <div className="py-2 px-3 rounded-xl bg-black/10 dark:bg-white/5 text-xs opacity-80">
        Attachment unavailable ({fileName})
      </div>
    );
  }

  if (mimeType.startsWith('image/')) {
    return (
      <>
        <div className="relative group rounded-xl overflow-hidden max-w-xs border border-black/10 dark:border-white/10">
          <img
            src={dataUrl}
            alt={fileName}
            referrerPolicy="no-referrer"
            onClick={() => setLightboxOpen(true)}
            className="max-h-64 w-full object-cover cursor-pointer"
          />
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Expand image"
            className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {lightboxOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
            onClick={() => setLightboxOpen(false)}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close preview"
              className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={dataUrl}
              alt={fileName}
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain"
            />
          </div>
        )}
      </>
    );
  }

  if (mimeType.startsWith('video/')) {
    return (
      <div className="rounded-xl overflow-hidden max-w-xs border border-black/10 dark:border-white/10 bg-black">
        <video src={dataUrl} controls className="max-h-64 w-full" preload="metadata" />
        <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] text-slate-300 bg-slate-900">
          <span className="truncate">{fileName}</span>
          <a href={dataUrl} download={fileName} className="text-blue-400 hover:underline shrink-0 ml-2">
            Save
          </a>
        </div>
      </div>
    );
  }

  return (
    <a
      href={dataUrl}
      download={fileName}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-colors ${
        isOwn
          ? 'border-white/20 bg-white/10 hover:bg-white/15 text-white'
          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131B2E] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
      }`}
    >
      <div className="w-9 h-9 rounded-lg bg-blue-500/20 text-blue-500 dark:text-blue-400 flex items-center justify-center shrink-0">
        <FileText className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold truncate">{fileName}</p>
        <p className="text-[11px] opacity-75 font-mono-num">
          {mimeType.includes('pdf') ? 'PDF' : 'Document'} · {formatFileSize(fileSize)}
        </p>
      </div>
      <Download className="w-4 h-4 shrink-0 opacity-80" />
    </a>
  );
}
