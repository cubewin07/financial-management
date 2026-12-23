import { useMemo } from 'react';
import { CustomFileInput } from '../ui/forms';
import { ScanLine, Clock, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { formatStorageMb } from '../../utils/finance';

export default function ReceiptScanner({
  files = [],
  onFilesChange,
  onScan,
  onQueue,
  onCancel,
  isProcessing = false,
  isQueueing = false,
  queueStatus = '',
  queueSuccess = false,
  isQueueError = false,
  error = '',
}) {
  const isBusy = isProcessing || isQueueing;
  const count = files.length;

  const totalBytes = useMemo(() => {
    return (files || []).reduce((sum, f) => sum + (f.size || 0), 0);
  }, [files]);

  const formattedMb = useMemo(() => formatStorageMb(totalBytes), [totalBytes]);

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <div>
        <h3 className="text-base font-bold text-[var(--on-surface)]">Read a receipt</h3>
        <p className="text-sm text-[var(--on-surface-variant)] mt-0.5">
          Scan it now and check the items, or leave it to be read this evening.
        </p>
      </div>

      {/* Main Drag & Drop Zone */}
      <div className="w-full">
        <CustomFileInput
          files={files}
          onChange={onFilesChange}
          accept="image/*,.pdf"
          disabled={isBusy}
          error={error}
        />
      </div>

      {/* Status banner if queueing, queued, or error */}
      {queueStatus && (
        <div
          role={isQueueError ? 'alert' : 'status'}
          aria-live="polite"
          className={`w-full p-3 rounded-xl text-xs font-medium flex items-center justify-center gap-2 border transition-all ${
            isQueueError
              ? 'bg-rose-950/60 text-rose-300 border-rose-500/40'
              : queueSuccess
              ? 'bg-emerald-950/50 text-emerald-300 border-emerald-500/40'
              : 'bg-indigo-950/40 text-indigo-300 border-indigo-500/30'
          }`}
        >
          {isQueueError ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : queueSuccess ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : isQueueing ? (
            <span className="w-3.5 h-3.5 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin shrink-0" />
          ) : (
            <Clock className="w-4 h-4 text-indigo-400 shrink-0" />
          )}
          <span>{queueStatus}</span>
        </div>
      )}

      {/* Two Action Paths when file(s) are present */}
      <div className="flex flex-col w-full gap-2.5 sm:gap-3 mt-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
          {/* Read now */}
          <button
            type="button"
            onClick={() => onScan && onScan(files)}
            disabled={count === 0 || isBusy}
            className="btn-primary w-full min-h-[44px] px-4 rounded-xl text-sm"
          >
            {isProcessing ? (
              <>
                <span className="w-4 h-4 border-2 border-slate-950/40 border-t-slate-950 rounded-full animate-spin" />
                <span>Reading…</span>
              </>
            ) : (
              <>
                <ScanLine className="w-4 h-4" />
                <span>{count > 1 ? `Scan ${count} receipts now` : 'Scan now'}</span>
              </>
            )}
          </button>

          {/* Leave for the scheduled reader */}
          <button
            type="button"
            onClick={() => onQueue && onQueue(files)}
            disabled={count === 0 || isBusy || !onQueue}
            className="btn-secondary w-full min-h-[44px] px-4 rounded-xl text-sm"
          >
            {isQueueing ? (
              <>
                <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                <span>Saving…</span>
              </>
            ) : (
              <>
                <Clock className="w-4 h-4" />
                <span>{count > 0 ? `Read this evening (${formattedMb})` : 'Read this evening'}</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onCancel}
          disabled={isBusy}
          className="btn-ghost self-center min-h-[44px] px-4 rounded-xl text-sm"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Enter it by hand instead</span>
        </button>
      </div>
    </div>
  );
}
