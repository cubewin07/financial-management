import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, FileUp, X } from 'lucide-react';
import useModalDialog from '../../hooks/useModalDialog';
import useBodyScrollLock from '../../hooks/useBodyScrollLock';
import { CustomCheckbox, CustomSelect } from '../ui/forms';
import { CATEGORIES, formatCurrency, formatShortDate, roundCurrency } from '../../utils/finance';
import { buildMerchantMemory } from '../../utils/merchantMemory';
import { buildImportCandidates, detectColumns, detectDateOrder, parseCsv } from '../../utils/bankImport';

// Statements are small; a cap keeps a wrong file from freezing the tab while it is parsed.
const MAX_STATEMENT_BYTES = 5 * 1024 * 1024;

const categoryOptions = CATEGORIES.map((category) => ({ label: category, value: category }));
const dateOrderOptions = [
  { value: 'dmy', label: 'Day / month' },
  { value: 'mdy', label: 'Month / day' },
];

// The date order follows whichever column holds the dates.
const withDateOrder = (rows, mapping) => ({
  ...mapping,
  dateOrder: detectDateOrder(rows.slice(mapping.headerIndex + 1).map((cells) => cells[mapping.columns.date] ?? '')),
});

export default function BankImportModal({ open, onClose, onImport, pastExpenses = [], defaultCurrency = 'NZD' }) {
  const reduceMotion = useReducedMotion();
  const currency = defaultCurrency || 'NZD';
  const money = (value) => formatCurrency(value, currency);
  const [file, setFile] = useState(null); // { name, rows, header }
  const [mapping, setMapping] = useState(null); // { headerIndex, columns, dateOrder }
  const [overrides, setOverrides] = useState({});
  const [status, setStatus] = useState({ state: 'idle', error: '', imported: 0 });
  const busy = status.state === 'saving';

  const reset = () => {
    setFile(null);
    setMapping(null);
    setOverrides({});
    setStatus({ state: 'idle', error: '', imported: 0 });
  };
  const safeClose = () => {
    if (busy) return;
    onClose();
  };
  const dialogRef = useModalDialog(open, safeClose);
  useBodyScrollLock(open);

  const memory = useMemo(() => buildMerchantMemory(pastExpenses), [pastExpenses]);
  const result = useMemo(
    () => (file && mapping ? buildImportCandidates(file.rows, mapping, { memory, existing: pastExpenses }) : null),
    [file, mapping, memory, pastExpenses],
  );
  const candidates = (result?.candidates || []).map((candidate) => ({ ...candidate, ...overrides[candidate.key] }));
  const selected = candidates.filter((candidate) => candidate.include);
  const selectedTotal = roundCurrency(selected.reduce((sum, candidate) => sum + candidate.amount, 0));
  const duplicateCount = candidates.filter((candidate) => candidate.duplicate).length;

  const handleFile = async (event) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    if (picked.size > MAX_STATEMENT_BYTES) {
      setStatus({ state: 'idle', error: `${picked.name} is over 5 MB. Export a shorter date range and try again.`, imported: 0 });
      return;
    }
    const rows = parseCsv(await picked.text());
    if (rows.length < 2) {
      setStatus({ state: 'idle', error: `${picked.name} has no rows to read. Export the statement as CSV and try again.`, imported: 0 });
      return;
    }
    const detected = detectColumns(rows);
    setFile({ name: picked.name, rows, header: detected.header });
    setMapping(withDateOrder(rows, { headerIndex: detected.headerIndex, columns: detected.columns }));
    setOverrides({});
    setStatus({ state: 'idle', error: '', imported: 0 });
  };

  const setColumn = (field, value) => {
    setMapping((prev) => {
      const next = { ...prev, columns: { ...prev.columns, [field]: Number(value) } };
      return field === 'date' ? withDateOrder(file.rows, next) : next;
    });
    setOverrides({});
  };
  const override = (key, patch) => setOverrides((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));

  const handleImport = async () => {
    setStatus({ state: 'saving', error: '', imported: 0 });
    try {
      await onImport(selected.map(({ amount, category, date, description }) => ({ amount, category, date, note: description })));
      setStatus({ state: 'done', error: '', imported: selected.length });
    } catch (err) {
      setStatus({ state: 'idle', error: err?.message || 'Could not import. Nothing was added.', imported: 0 });
    }
  };

  const columnOptions = (optional) => [
    ...(optional ? [{ value: '-1', label: 'None' }] : []),
    ...(file?.header || []).map((name, index) => ({ value: String(index), label: name || `Column ${index + 1}` })),
  ];
  const columnsReady = mapping && mapping.columns.date >= 0 && (mapping.columns.debit >= 0 || mapping.columns.amount >= 0);
  const notes = [
    duplicateCount > 0 && `${duplicateCount} already added, left unticked`,
    result?.skippedIncome > 0 && `${result.skippedIncome} money in, skipped`,
    result?.unreadable > 0 && `${result.unreadable} without a readable date or amount`,
  ].filter(Boolean);

  return (
    <AnimatePresence onExitComplete={reset}>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.12 : 0.25 }}
          className="fixed inset-0 z-[160] flex items-center justify-center bg-black/60 backdrop-blur-md px-3 sm:px-4 py-3 sm:py-6 overscroll-contain"
          onClick={safeClose}
        >
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="bank-import-title"
            className="outline-none w-full max-w-3xl glass-card rounded-2xl p-4 sm:p-8 max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto overscroll-contain border border-[color-mix(in_srgb,var(--outline-variant)_40%,transparent)] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 sm:mb-6 flex items-start sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 id="bank-import-title" className="card-title">
                  Import bank statement
                </h2>
                <p className="card-eyebrow mt-0.5 truncate">
                  {file ? file.name : 'Money out becomes expenses. Money in is left out.'}
                </p>
              </div>
              <button
                type="button"
                onClick={safeClose}
                disabled={busy}
                aria-label="Close"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {status.state === 'done' ? (
              <div className="py-8 text-center space-y-4" role="status">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                  <Check size={22} aria-hidden="true" />
                </span>
                <p className="text-base font-semibold text-[var(--on-surface)]">
                  Added {status.imported} expense{status.imported === 1 ? '' : 's'}.
                </p>
                <div className="flex justify-center gap-2">
                  <button type="button" onClick={reset} className="btn-secondary min-h-[44px] px-4 rounded-xl text-sm">Import another file</button>
                  <button type="button" onClick={onClose} className="btn-primary min-h-[44px] px-4 rounded-xl text-sm">Done</button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <label
                  className={`flex items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 bg-white/[0.03] hover:bg-white/[0.06] px-4 text-center cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-purple-400/70 ${
                    file ? 'min-h-[44px] py-2' : 'flex-col py-6'
                  }`}
                >
                  <FileUp size={file ? 16 : 22} className="text-[var(--primary)]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[var(--on-surface)]">{file ? 'Choose a different file' : 'Choose a CSV statement'}</span>
                  {!file && <span className="text-xs text-[var(--on-surface-variant)]">Download it from your bank's transactions page.</span>}
                  <input type="file" accept=".csv,text/csv" className="sr-only" onChange={handleFile} />
                </label>

                {file && mapping && (
                  <>
                    <fieldset className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                      <legend className="card-eyebrow mb-2">Columns</legend>
                      <CustomSelect label="Date" options={columnOptions(false)} value={String(mapping.columns.date)} onChange={(v) => setColumn('date', v)} />
                      <CustomSelect label="Description" options={columnOptions(true)} value={String(mapping.columns.description)} onChange={(v) => setColumn('description', v)} />
                      <CustomSelect
                        label={mapping.columns.debit >= 0 ? 'Money out' : 'Amount'}
                        options={columnOptions(false)}
                        value={String(mapping.columns.debit >= 0 ? mapping.columns.debit : mapping.columns.amount)}
                        onChange={(v) => setColumn(mapping.columns.debit >= 0 ? 'debit' : 'amount', v)}
                      />
                      <CustomSelect
                        label="Dates read"
                        options={dateOrderOptions}
                        value={mapping.dateOrder}
                        onChange={(v) => setMapping((prev) => ({ ...prev, dateOrder: v }))}
                      />
                    </fieldset>

                    {!columnsReady ? (
                      <p role="alert" className="text-sm text-amber-300">Pick the date and amount columns to see the expenses.</p>
                    ) : candidates.length === 0 ? (
                      <p className="text-sm text-[var(--on-surface-variant)]">No spending found with these columns.{notes.length ? ` ${notes.join(', ')}.` : ''}</p>
                    ) : (
                      <>
                        {notes.length > 0 && <p className="text-xs text-[var(--on-surface-variant)]">{notes.join(', ')}.</p>}
                        <ul className="ruled-list sm:max-h-[46vh] sm:overflow-y-auto sm:overscroll-contain sm:pr-1" aria-label="Expenses to import">
                          {candidates.map((candidate) => (
                            <li
                              key={candidate.key}
                              className={`py-2.5 grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[auto_minmax(0,1fr)_10rem_minmax(5.5rem,auto)] items-center gap-x-3 gap-y-2 ${candidate.include ? '' : 'opacity-55'}`}
                            >
                              <CustomCheckbox checked={candidate.include} onChange={(checked) => override(candidate.key, { include: checked })} />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[var(--on-surface)] break-words">{candidate.description}</p>
                                <p className="text-[11px] text-[var(--on-surface-variant)]">
                                  {formatShortDate(candidate.date)}
                                  {candidate.duplicate && <span className="text-amber-300 font-semibold">, already added</span>}
                                </p>
                              </div>
                              <span className="text-sm font-bold tabular-nums text-[var(--on-surface)] text-right sm:order-last">{money(candidate.amount)}</span>
                              <CustomSelect
                                className="col-span-3 sm:col-span-1"
                                ariaLabel={`Category for ${candidate.description}`}
                                options={categoryOptions}
                                value={candidate.category}
                                onChange={(category) => override(candidate.key, { category })}
                              />
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </>
                )}

                {status.error && <p role="alert" className="text-sm text-rose-300">{status.error}</p>}

                {candidates.length > 0 && (
                  <div className="sticky -bottom-4 sm:static -mx-4 px-4 pb-4 sm:mx-0 sm:px-0 sm:pb-0 bg-[var(--surface-container)] sm:bg-transparent backdrop-blur-md sm:backdrop-blur-none flex items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                    <p className="text-sm text-[var(--on-surface-variant)] tabular-nums">
                      <strong className="text-[var(--on-surface)]">{selected.length}</strong> selected, {money(selectedTotal)}
                    </p>
                    <button type="button" onClick={handleImport} disabled={busy || selected.length === 0} className="btn-primary min-h-[44px] px-5 rounded-xl text-sm shrink-0">
                      {busy ? 'Importing…' : `Import ${selected.length}`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
