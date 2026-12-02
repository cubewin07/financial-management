import { useState, useRef, useEffect, useId } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UploadCloud, FileText, X } from 'lucide-react';

export function CustomFileInput({
  files = [],
  onChange,
  accept = 'image/*,.pdf',
  label,
  error,
  disabled = false,
  className = '',
  multiple = true,
}) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [isDragOver, setIsDragOver] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [rejectionError, setRejectionError] = useState('');
  const fileInputRef = useRef(null);
  const displayError = error || rejectionError;

  // Manage preview URL lifecycle cleanly for single-image preview
  useEffect(() => {
    if (files.length === 1 && files[0].type?.startsWith('image/')) {
      const url = URL.createObjectURL(files[0]);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl(null);
  }, [files]);

  const handleIncomingFiles = (incomingList) => {
    if (!incomingList || incomingList.length === 0) return;
    const arr = Array.from(incomingList);
    const valid = arr.filter(f => 
      f.type?.startsWith('image/') || f.type === 'application/pdf' || /\.(jpe?g|png|webp|heic|heif|pdf)$/i.test(f.name)
    );
    const rejectedCount = arr.length - valid.length;
    if (valid.length === 0) {
      setRejectionError('Unsupported file type. Please choose PNG, JPG, WebP, HEIC, or PDF.');
      return;
    }
    setRejectionError(
      rejectedCount > 0
        ? `Skipped ${rejectedCount} unsupported file${rejectedCount > 1 ? 's' : ''}. Only PNG, JPG, WebP, HEIC, or PDF are supported.`
        : '',
    );

    if (!multiple) {
      if (onChange) {
        onChange([valid[0]]);
      }
      return;
    }

    // Append without duplicate names
    const existingNames = new Set(files.map(f => f.name + f.size));
    const filteredNew = valid.filter(f => !existingNames.has(f.name + f.size));
    if (onChange) {
      onChange([...files, ...filteredNew]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleIncomingFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveSingle = (e) => {
    e.stopPropagation();
    if (disabled) return;
    setRejectionError('');
    if (onChange) onChange([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveIndex = (e, index) => {
    e.stopPropagation();
    if (disabled) return;
    setRejectionError('');
    const updated = files.filter((_, i) => i !== index);
    if (onChange) onChange(updated);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const totalSizeKb = files.reduce((acc, f) => acc + f.size, 0) / 1024;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="text-xs font-medium text-slate-300 tracking-wide">
          {label}
        </label>
      )}

      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        aria-invalid={Boolean(displayError)}
        aria-describedby={displayError ? errorId : undefined}
        onChange={(e) => {
          if (e.target.files) {
            handleIncomingFiles(e.target.files);
          }
          e.target.value = '';
        }}
        className="sr-only peer"
        disabled={disabled}
      />

      <div
        onClick={() => !disabled && fileInputRef.current?.click()}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative group cursor-pointer border-2 border-dashed rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center transition-all duration-300 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-400/60 peer-focus-visible:border-cyan-400/60 ${
          disabled ? 'opacity-50 cursor-not-allowed border-white/10' : ''
        } ${
          isDragOver
            ? 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_25px_rgba(0,238,252,0.25)]'
            : files.length > 0
            ? 'border-emerald-500/50 bg-slate-900/80'
            : displayError
            ? 'border-red-500/50 bg-slate-900/60'
            : 'border-white/15 bg-slate-900/40 hover:border-cyan-400/40 hover:bg-slate-900/70'
        }`}
      >
        <AnimatePresence mode="wait">
          {files.length === 1 ? (
            <motion.div
              key="single-selected"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex items-center justify-between w-full px-2"
            >
              <div className="flex items-center gap-3 overflow-hidden text-left">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Receipt thumbnail"
                    className="w-12 h-12 object-cover rounded-xl border border-white/10 flex-shrink-0"
                    onError={() => setPreviewUrl(null)}
                  />
                ) : (
                  <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 flex-shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                )}
                <div className="overflow-hidden">
                  <p className="text-sm font-semibold text-slate-100 truncate">{files[0].name}</p>
                  <p className="text-xs text-slate-400">
                    {(files[0].size / 1024).toFixed(1)} KB • Ready to process
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={handleRemoveSingle}
                className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-white/10 transition-colors flex items-center justify-center flex-shrink-0 ml-2 disabled:opacity-50 disabled:cursor-not-allowed"
                aria-label="Remove receipt"
                title="Remove receipt"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          ) : files.length > 1 ? (
            <motion.div
              key="multi-selected"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex flex-col w-full text-left gap-2.5"
            >
              <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs font-semibold text-slate-200">
                    {files.length} receipts selected
                  </span>
                  <span className="text-[11px] text-slate-400">
                    ({totalSizeKb.toFixed(1)} KB total)
                  </span>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={handleRemoveSingle}
                  className="text-xs font-medium text-slate-400 hover:text-red-400 transition-colors min-h-[44px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-md hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Clear all
                </button>
              </div>

              {/* High-density horizontal pill chip wrap */}
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                {files.map((file, idx) => (
                  <span
                    key={`${file.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg bg-slate-800/90 border border-white/10 text-xs text-slate-200 shadow-sm"
                  >
                    <FileText className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                    <span className="truncate max-w-[130px] sm:max-w-[160px] text-[11px]">
                      {file.name}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {(file.size / 1024).toFixed(0)}k
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={(e) => handleRemoveIndex(e, idx)}
                      className="min-w-[44px] min-h-[44px] sm:min-w-7 sm:min-h-7 -my-1 -mr-1.5 flex items-center justify-center rounded-md hover:bg-white/10 text-slate-400 hover:text-red-400 transition-colors ml-0.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label={`Remove ${file.name}`}
                      title="Remove"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>

              <p className="text-[11px] text-slate-400 text-center pt-0.5">
                + Click or drop more to add receipts
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="prompt"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-2"
            >
              <div className="p-3 rounded-full bg-cyan-500/10 text-cyan-400 group-hover:scale-110 transition-transform duration-300">
                <UploadCloud className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-200">
                  Click or drag receipts to upload
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {multiple ? 'Supports multiple PNG, JPG, WebP, PDF files' : 'Supports PNG, JPG, WebP, or PDF'}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {displayError && (
        <span id={errorId} role="alert" className="text-xs text-red-400 mt-0.5">
          {displayError}
        </span>
      )}
    </div>
  );
}
