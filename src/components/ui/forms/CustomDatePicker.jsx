import { useState, useRef, useEffect, useLayoutEffect, useMemo, useId } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { format, parseISO, isValid, addMonths, subMonths } from 'date-fns';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { getPopoverPlacement } from '../../../utils/popoverPosition';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const DAYS_HEADER = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export function CustomDatePicker({
  value,
  onChange,
  label,
  placeholder = 'Select date...',
  error,
  disabled = false,
  className = '',
  required = false,
  id,
}) {
  const generatedId = useId();
  const pickerId = id || generatedId;
  const errorId = `${pickerId}-error`;
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef(null);
  const popoverRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 296, maxHeight: 420 });

  // Parse current value into a Date object or null
  const selectedDate = useMemo(() => {
    if (!value) return null;
    if (value instanceof Date) return isValid(value) ? value : null;
    if (typeof value === 'string') {
      const parsed = parseISO(value);
      return isValid(parsed) ? parsed : null;
    }
    return null;
  }, [value]);

  // Calendar view state (year and month)
  const [viewDate, setViewDate] = useState(() => selectedDate || new Date());

  useEffect(() => {
    if (selectedDate) setViewDate(selectedDate);
  }, [selectedDate]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEscape = (event) => {
      if (event.key !== 'Escape') return;
      // Close only this popover, not the modal that contains it.
      event.stopPropagation();
      setIsOpen(false);
      buttonRef.current?.focus();
    };
    window.addEventListener('keydown', handleEscape, true);
    return () => window.removeEventListener('keydown', handleEscape, true);
  }, [isOpen]);

  // Position calculation for portal popover
  const updateCoords = () => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const width = Math.min(312, window.innerWidth - 20);
      // scrollHeight is the full content height even while maxHeight is clipping it (+2 for borders)
      const content = popoverRef.current?.scrollHeight;
      const height = content ? Math.min(480, content + 2) : 450;
      const left = Math.max(10, Math.min(rect.right - width, window.innerWidth - width - 10));

      setCoords({ ...getPopoverPlacement(rect, height, window, { minHeight: 200 }), left, width });
    }
  };

  // Move keyboard and screen-reader focus into the calendar when it opens
  useEffect(() => {
    if (!isOpen) return undefined;
    const frameId = requestAnimationFrame(() => {
      const popover = popoverRef.current;
      const target =
        popover?.querySelector('[aria-pressed="true"]') ||
        popover?.querySelector('[aria-current="date"]') ||
        popover?.querySelector('button');
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frameId);
  }, [isOpen]);

  useIsomorphicLayoutEffect(() => {
    if (!isOpen) return undefined;
    updateCoords();

    const handleClickOutside = (e) => {
      if (
        buttonRef.current && !buttonRef.current.contains(e.target) &&
        popoverRef.current && !popoverRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleScroll = (e) => {
      if (popoverRef.current?.contains(e.target)) return;
      updateCoords();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', handleScroll, true);
    window.visualViewport?.addEventListener('resize', updateCoords);
    window.visualViewport?.addEventListener('scroll', updateCoords);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', handleScroll, true);
      window.visualViewport?.removeEventListener('resize', updateCoords);
      window.visualViewport?.removeEventListener('scroll', updateCoords);
    };
  }, [isOpen]);

  // Generate 42 calendar grid cells
  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInCurrentMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const cells = [];

    // Prev month padding
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const dateObj = new Date(year, month - 1, dayNum);
      cells.push({ dayNum, dateObj, isCurrentMonth: false });
    }

    // Current month days
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      const dateObj = new Date(year, month, d);
      cells.push({ dayNum: d, dateObj, isCurrentMonth: true });
    }

    // Next month padding to fill grid
    const remaining = 42 - cells.length;
    for (let n = 1; n <= remaining; n++) {
      const dateObj = new Date(year, month + 1, n);
      cells.push({ dayNum: n, dateObj, isCurrentMonth: false });
    }

    return cells;
  }, [year, month]);

  const handleSelectDate = (dateObj) => {
    const formatted = format(dateObj, 'yyyy-MM-dd');
    onChange?.(formatted);
    setIsOpen(false);
    buttonRef.current?.focus();
  };

  const handlePopoverKeyDown = (e) => {
    if (e.key !== 'Tab' || !popoverRef.current) return;
    e.stopPropagation();
    const focusables = [...popoverRef.current.querySelectorAll('button:not([disabled])')];
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if ((e.shiftKey && document.activeElement === first) || (!e.shiftKey && document.activeElement === last)) {
      e.preventDefault();
      setIsOpen(false);
      buttonRef.current?.focus();
    }
  };

  const handlePrevMonth = () => setViewDate(subMonths(viewDate, 1));
  const handleNextMonth = () => setViewDate(addMonths(viewDate, 1));

  const handleQuickPreset = (offsetDays) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    handleSelectDate(d);
  };

  const handleAddMonthsPreset = (months) => {
    handleSelectDate(addMonths(new Date(), months));
  };

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const selectedStr = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : '';

  return (
    <div className={`relative flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={pickerId} className="text-xs font-medium text-slate-300 tracking-wide">
          {label} {required && <span className="text-cyan-400">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        <button
          id={pickerId}
          ref={buttonRef}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          onClick={() => !disabled && setIsOpen((prev) => !prev)}
          className={`w-full h-11 pl-3.5 ${
            value && !disabled && !required ? 'pr-11' : 'pr-3.5'
          } rounded-xl text-base sm:text-sm font-medium flex items-center justify-between transition-all duration-200 text-left border ${
            disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
          } ${
            isOpen
              ? 'border-cyan-400/50 bg-slate-900/90 shadow-[0_0_15px_rgba(0,238,252,0.15)] ring-2 ring-cyan-400/20'
              : error
              ? 'border-red-500/50 bg-slate-900/60'
              : 'border-white/10 bg-slate-900/60 hover:border-white/20 hover:bg-slate-900/80'
          }`}
        >
          <div className="flex items-center gap-2.5 overflow-hidden">
            <CalendarIcon className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className={`truncate ${selectedDate ? 'text-slate-100 font-semibold' : 'text-slate-400'}`}>
              {selectedDate ? format(selectedDate, 'MMM dd, yyyy') : placeholder}
            </span>
          </div>
        </button>

        {value && !disabled && !required && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange?.('');
            }}
            className="absolute right-0 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            aria-label="Clear date"
            title="Clear date"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Render custom date picker portal directly into document.body */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.div
                ref={popoverRef}
                data-modal-popover="true"
                role="dialog"
                aria-modal="false"
                aria-label="Choose date"
                onKeyDown={handlePopoverKeyDown}
                initial={{ opacity: 0, y: coords.openUpward ? 6 : -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUpward ? 6 : -6, scale: 0.98 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                style={{
                  position: 'fixed',
                  top: coords.top,
                  bottom: coords.bottom,
                  left: `${coords.left}px`,
                  width: `${coords.width}px`,
                  maxHeight: `${coords.maxHeight}px`,
                }}
                className="z-[200] p-3.5 rounded-2xl border border-cyan-400/30 bg-slate-950/[0.98] backdrop-blur-2xl shadow-[0_12px_45px_rgba(0,0,0,0.85)] text-slate-100 select-none overflow-y-auto overscroll-contain"
              >
                {/* Quick Presets Bar */}
                <div className="flex items-center gap-1.5 pb-2 mb-2.5 border-b border-white/10 text-xs">
                  <button
                    type="button"
                    onClick={() => handleQuickPreset(0)}
                    className="flex-1 min-h-[44px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-300 font-medium transition-colors cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickPreset(-1)}
                    className="flex-1 min-h-[44px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-300 font-medium transition-colors cursor-pointer"
                  >
                    Yesterday
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddMonthsPreset(1)}
                    className="flex-1 min-h-[44px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-300 font-medium transition-colors cursor-pointer"
                  >
                    +1 Month
                  </button>
                </div>

                {/* Header: Month Year Nav */}
                <div className="flex items-center justify-between px-1 mb-2.5">
                  <span className="text-sm font-bold text-slate-100">
                    {MONTH_NAMES[month]} {year}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      className="w-11 h-11 sm:w-8 sm:h-8 rounded-lg bg-white/5 hover:bg-cyan-500/20 text-slate-300 hover:text-white flex items-center justify-center border border-white/10 transition-colors cursor-pointer"
                      aria-label="Previous month"
                    >
                      <ChevronLeft className="w-4 h-4 text-cyan-400" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      className="w-11 h-11 sm:w-8 sm:h-8 rounded-lg bg-white/5 hover:bg-cyan-500/20 text-slate-300 hover:text-white flex items-center justify-center border border-white/10 transition-colors cursor-pointer"
                      aria-label="Next month"
                    >
                      <ChevronRight className="w-4 h-4 text-cyan-400" />
                    </button>
                  </div>
                </div>

                {/* Days of Week Header */}
                <div className="grid grid-cols-7 gap-1 text-center mb-1">
                  {DAYS_HEADER.map((day) => (
                    <span key={day} className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider py-1">
                      {day}
                    </span>
                  ))}
                </div>

                {/* Days Grid */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {calendarCells.map(({ dayNum, dateObj, isCurrentMonth }, idx) => {
                    const formattedCell = format(dateObj, 'yyyy-MM-dd');
                    const isSelected = formattedCell === selectedStr;
                    const isToday = formattedCell === todayStr;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectDate(dateObj)}
                        aria-label={format(dateObj, 'EEEE, MMMM d, yyyy')}
                        aria-pressed={isSelected}
                        aria-current={isToday ? 'date' : undefined}
                        className={`min-h-[44px] sm:min-h-[32px] rounded-lg text-xs font-semibold flex items-center justify-center transition-all cursor-pointer ${isSelected
                            ? 'bg-gradient-to-r from-cyan-400 to-teal-400 text-slate-950 font-extrabold shadow-[0_0_12px_rgba(0,238,252,0.5)] scale-105'
                            : isToday
                              ? 'border border-cyan-400/60 text-cyan-300 font-bold bg-cyan-500/10 hover:bg-cyan-500/25'
                              : isCurrentMonth
                                ? 'text-slate-200 hover:bg-cyan-500/20 hover:text-cyan-200'
                                : 'text-slate-500 opacity-70 hover:bg-white/5'
                          }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {error && (
        <span id={errorId} role="alert" className="text-xs text-red-400 mt-0.5">
          {error}
        </span>
      )}
    </div>
  );
}
