import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import useModalDialog from '../hooks/useModalDialog';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp,
  PieChart,
  Plus,
  Trash2,
  Wallet,
  Coins,
  Building,
  Landmark,
  X,
  RefreshCw,
} from 'lucide-react';
import { formatCurrency, formatMonthLabel, roundCurrency } from '../utils/finance';
import { FALLBACK_RATES } from '../utils/exchangeRates';
import {
  INVESTMENT_CATEGORY_COLORS,
  INVESTMENT_CURRENCY_OPTIONS,
  normalizeInvestmentCurrency,
  summarizeInvestments,
  withConvertedInvestments,
} from '../utils/investments';
import useInvestments from '../hooks/useInvestments';
import { useConfirm } from '../context/ConfirmationContext';
import { CustomInput, CustomNumberInput, CustomSelect, CustomCheckbox } from '../components/ui/forms';
import EmptyState from '../components/shell/EmptyState';
import LoadingState from '../components/shell/LoadingState';
import PageHeader from '../components/shell/PageHeader';
import CardHeader from '../components/ui/CardHeader';
import NetWorthHistory from '../components/investments/NetWorthHistory';
import useUserRows from '../hooks/useUserRows';
import { currentMonthKey, getNetWorthPace, getNetWorthSeries, shouldRecordNetWorth } from '../utils/netWorth';
import FitAmount from '../components/ui/FitAmount';

export default function InvestmentsPage({
  defaultCurrency = 'NZD',
  exchangeRates = FALLBACK_RATES,
  userId = null,
  usualMonthlySpend = null,
}) {
  const confirm = useConfirm();
  const resolvedCurrency = normalizeInvestmentCurrency(defaultCurrency, 'NZD');

  const {
    investments: rawAssets,
    loading,
    error: hookError,
    addInvestment,
    updateInvestment,
    deleteInvestment,
    reloadInvestments,
  } = useInvestments({
    userId,
    defaultCurrency: resolvedCurrency,
  });

  const assets = useMemo(
    () => withConvertedInvestments(rawAssets, resolvedCurrency, exchangeRates),
    [rawAssets, resolvedCurrency, exchangeRates],
  );

  const {
    totalNetWorth,
    liquidTotal,
    illiquidTotal,
    liquidPercent,
    illiquidPercent,
    categoryTotals,
    convertedCount,
    missingConversionCount,
  } = useMemo(() => summarizeInvestments(assets), [assets]);

  // Keep this month's net worth reading in step with the portfolio; past months stay as recorded.
  const netWorthSnapshots = useUserRows('net_worth_snapshots', userId, { orderBy: 'month', ascending: true });
  const { rows: snapshotRows, loading: snapshotsLoading, upsert: upsertSnapshot } = netWorthSnapshots;
  useEffect(() => {
    if (loading || snapshotsLoading) return;
    const reading = { netWorth: totalNetWorth, liquid: liquidTotal };
    if (!shouldRecordNetWorth({ snapshots: snapshotRows, ...reading, assetCount: assets.length, missingConversionCount })) return;
    upsertSnapshot(
      { month: currentMonthKey(), net_worth: totalNetWorth, liquid: liquidTotal, recorded_at: new Date().toISOString() },
      'user_id,month',
    );
  }, [loading, snapshotsLoading, snapshotRows, totalNetWorth, liquidTotal, assets.length, missingConversionCount, upsertSnapshot]);

  const pace = useMemo(() => getNetWorthPace(getNetWorthSeries(snapshotRows)), [snapshotRows]);
  // How long the easy-to-reach money would cover the usual spending with nothing coming in.
  const monthsCovered = usualMonthlySpend?.average > 0 ? liquidTotal / usualMonthlySpend.average : null;
  const currencyTotals = useMemo(() => {
    const totals = {};
    for (const asset of assets) {
      if (asset.conversion_missing) continue;
      const code = normalizeInvestmentCurrency(asset.currency, resolvedCurrency);
      totals[code] = (totals[code] || 0) + asset.base_value;
    }
    return Object.entries(totals).sort((a, b) => b[1] - a[1]);
  }, [assets, resolvedCurrency]);
  const largestAsset = [...assets].filter((asset) => !asset.conversion_missing).sort((a, b) => b.base_value - a.base_value)[0];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState(null);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    category: 'Cash',
    currency: resolvedCurrency,
    value: '',
    isLiquid: true,
  });

  const safeCloseModal = () => {
    if (isSaving) return;
    setModalOpen(false);
  };

  useEffect(() => {
    if (!modalOpen || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [modalOpen]);

  const dialogRef = useModalDialog(modalOpen, safeCloseModal);

  const handleOpenAdd = () => {
    setEditingAsset(null);
    setFormError('');
    setFormData({
      name: '',
      category: 'Cash',
      currency: resolvedCurrency,
      value: '',
      isLiquid: true,
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (asset) => {
    setEditingAsset(asset);
    setFormError('');
    setFormData({
      name: asset.name,
      category: asset.category,
      currency: normalizeInvestmentCurrency(asset.currency, resolvedCurrency),
      value: String(asset.market_value ?? ''),
      isLiquid: Boolean(asset.is_liquid),
    });
    setModalOpen(true);
  };

  const handleDelete = async (asset) => {
    if (deletingId !== null) return;
    const assetCurrency = normalizeInvestmentCurrency(asset.currency, resolvedCurrency);
    const isConfirmed = await confirm({
      title: 'Remove this asset?',
      message: `${asset.name}, ${formatCurrency(asset.market_value, assetCurrency)}`,
      description: 'It will no longer count towards your net worth.',
      confirmText: 'Remove asset',
      cancelText: 'Cancel',
      variant: 'danger',
    });
    if (!isConfirmed) return;

    setActionError('');
    setDeletingId(asset.id);
    try {
      const { error } = await deleteInvestment(asset.id);
      if (error) {
        setActionError(error.message || 'Could not remove this asset. Try again.');
      }
    } catch (err) {
      setActionError(err?.message || 'Could not remove this asset. Try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (isSaving) return;

    const trimmedName = formData.name.trim();
    if (!trimmedName) {
      setFormError('Enter an asset name.');
      return;
    }

    const parsedValue = Number(formData.value);
    if (formData.value === '' || !Number.isFinite(parsedValue) || parsedValue < 0) {
      setFormError('Enter a valid asset value of 0 or greater.');
      return;
    }

    const cleanValue = roundCurrency(parsedValue);
    const payload = {
      name: trimmedName,
      category: formData.category,
      currency: normalizeInvestmentCurrency(formData.currency, resolvedCurrency),
      market_value: cleanValue,
      is_liquid: Boolean(formData.isLiquid),
    };

    setFormError('');
    setActionError('');
    setIsSaving(true);
    try {
      const result = editingAsset
        ? await updateInvestment(editingAsset.id, payload)
        : await addInvestment(payload);

      if (result?.error) {
        setFormError(result.error.message || 'Could not save this asset. Try again.');
        return;
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err?.message || 'Could not save this asset. Try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const getAssetIcon = (category) => {
    switch (category) {
      case 'Cash':
        return <Wallet size={17} />;
      case 'Equities':
        return <TrendingUp size={17} />;
      case 'Retirement':
        return <Landmark size={17} />;
      case 'Crypto':
        return <Coins size={17} />;
      case 'Property':
        return <Building size={17} />;
      default:
        return <PieChart size={17} />;
    }
  };

  const visibleError = actionError || hookError;
  const formCurrency = normalizeInvestmentCurrency(formData.currency, resolvedCurrency);
  const allMissingConversion = convertedCount === 0 && missingConversionCount > 0;

  return (
    <div className="space-y-5 sm:space-y-8">
      <PageHeader
        title="Investments and assets"
        description="What you own, what it is worth and how much of it you could reach quickly."
        actions={
          <button type="button" onClick={handleOpenAdd} className="btn-primary min-h-[44px] px-5 rounded-xl text-sm">
            <Plus size={16} /> Add asset
          </button>
        }
      />

      {visibleError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs sm:text-sm"
        >
          <span className="min-w-0 break-words">{visibleError}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {hookError && (
              <button
                type="button"
                onClick={reloadInvestments}
                className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-rose-100 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={14} />
                Retry
              </button>
            )}
            {actionError && (
              <button
                type="button"
                onClick={() => setActionError('')}
                aria-label="Dismiss error"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 text-rose-200 cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      )}

      {loading && assets.length === 0 ? (
        <LoadingState message="Loading your assets…" />
      ) : (
        <>
          {assets.length === 0 && (
            <div className="glass-card">
              <EmptyState
                title="No assets yet"
                description="Add what you own, like cash, shares or KiwiSaver, to see your total."
                action={
                  <button type="button" onClick={handleOpenAdd} className="btn-primary min-h-[44px] py-2.5 px-5 text-sm font-bold cursor-pointer">
                    Add your first asset
                  </button>
                }
              />
            </div>
          )}

          {assets.length > 0 && (
            <>
              <section className="glass-card p-4 sm:p-7 pb-1 sm:pb-3" aria-label="Net worth">
                <div className="grid grid-cols-1 gap-6 lg:gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
                  <div className="min-w-0 flex flex-col">
                    <h3 className="stat-label">Net worth</h3>
                    <p className="mt-1 text-4xl sm:text-5xl lg:text-4xl xl:text-5xl font-bold tracking-tight tabular-nums leading-none text-[var(--on-surface)] break-words">
                      <FitAmount>{allMissingConversion ? 'Not available' : formatCurrency(totalNetWorth, resolvedCurrency)}</FitAmount>
                    </p>
                    <p className="mt-2 text-sm text-[var(--on-surface-variant)]">
                      Across {assets.length} {assets.length === 1 ? 'asset' : 'assets'}
                    </p>
                    {missingConversionCount > 0 && (
                      <p className="mt-1 text-xs text-amber-300">
                        {missingConversionCount} left out until an exchange rate is available
                      </p>
                    )}

                    {!allMissingConversion && (
                      <div className="mt-5 lg:mt-auto lg:pt-6">
                        <div className="flex gap-0.5 h-2.5" aria-hidden="true">
                          {liquidTotal > 0 && (
                            <div className="h-full rounded-l-full last:rounded-r-full bg-[var(--primary)]" style={{ width: `${liquidPercent}%` }} />
                          )}
                          {illiquidTotal > 0 && <div className="h-full flex-1 first:rounded-l-full rounded-r-full bg-[#7a92c3]" />}
                        </div>
                        <ul className="mt-3 space-y-1.5 text-sm">
                          {[
                            { label: 'Easy to reach', value: liquidTotal, percent: liquidPercent, color: 'bg-[var(--primary)]' },
                            { label: 'Long term', value: illiquidTotal, percent: illiquidPercent, color: 'bg-[#7a92c3]' },
                          ].map((part) => (
                            <li key={part.label} className="flex items-center gap-2">
                              <span className={`w-2.5 h-2.5 rounded-[3px] shrink-0 ${part.color}`} aria-hidden="true" />
                              <span className="text-[var(--on-surface-variant)]">{part.label}</span>
                              <span className="ml-auto font-semibold tabular-nums text-[var(--on-surface)]">
                                {formatCurrency(part.value, resolvedCurrency)}
                              </span>
                              <span className="w-10 text-right text-xs text-[var(--outline)]">{part.percent}%</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  <NetWorthHistory snapshots={snapshotRows} currency={resolvedCurrency} />
                </div>

                <dl className="ledger-row mt-4 sm:mt-6 grid grid-cols-1 sm:grid-cols-3">
                  {[
                    {
                      label: 'Easy-to-reach money covers',
                      value: monthsCovered === null ? 'Not enough history' : `${monthsCovered >= 10 ? Math.round(monthsCovered) : monthsCovered.toFixed(1)} months`,
                      note: monthsCovered === null ? 'Needs a finished month of spending' : `at your usual ${formatCurrency(usualMonthlySpend.average, resolvedCurrency)} a month`,
                    },
                    {
                      label: 'Average change a month',
                      value: pace ? `${pace.average > 0 ? '+' : pace.average < 0 ? '−' : ''}${formatCurrency(Math.abs(pace.average), resolvedCurrency)}` : 'Not enough history',
                      note: pace
                        ? `${pace.latest.amount >= 0 ? 'Up' : 'Down'} ${formatCurrency(Math.abs(pace.latest.amount), resolvedCurrency)} since ${formatMonthLabel(pace.latest.since)}`
                        : 'Needs two months of readings',
                    },
                    {
                      label: 'Largest asset',
                      value: largestAsset && totalNetWorth > 0 ? `${Math.round((largestAsset.base_value / totalNetWorth) * 100)}% of the total` : 'Not available',
                      note: largestAsset?.name || '',
                    },
                  ].map((figure) => (
                    <div key={figure.label} className="min-w-0 py-3 sm:py-4 sm:px-6 sm:first:pl-0 sm:last:pr-0 flex sm:block items-baseline justify-between flex-wrap gap-x-3">
                      <dt className="stat-label">{figure.label}</dt>
                      <dd className="text-base sm:text-xl font-bold tabular-nums text-[var(--on-surface)] sm:mt-0.5">{figure.value}</dd>
                      <dd className="w-full text-xs text-[var(--outline)] sm:mt-0.5 break-words">{figure.note}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[5fr_7fr] items-start">
                <section className="glass-card p-4 sm:p-6" aria-label="Allocation">
                  <CardHeader title="Where it is held" />
                  <ul className="space-y-4">
                    {[...categoryTotals]
                      .sort((a, b) => b.total - a.total)
                      .map((cat, _, sorted) => (
                        <li key={cat.name}>
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                            <span className="font-medium text-[var(--on-surface)]">{cat.name}</span>
                            <span className="ml-auto">
                              <span className="font-semibold tabular-nums text-[var(--on-surface)]">{formatCurrency(cat.total, resolvedCurrency)}</span>
                              <span className="inline-block w-11 text-right text-xs text-[var(--outline)]">{cat.displayPercent}%</span>
                            </span>
                          </div>
                          <div className="mt-1.5 h-2.5" aria-hidden="true">
                            <div
                              className="h-full rounded-r"
                              style={{ width: `${sorted[0].total > 0 ? (cat.total / sorted[0].total) * 100 : 0}%`, backgroundColor: cat.color }}
                            />
                          </div>
                        </li>
                      ))}
                  </ul>
                  {currencyTotals.length > 1 && (
                    <div className="mt-5 pt-4 border-t border-[var(--rule)]">
                      <h4 className="text-sm font-semibold text-[var(--on-surface)] mb-3">By currency</h4>
                      <ul className="grid grid-cols-[auto_minmax(2rem,1fr)_auto] items-center gap-x-3 gap-y-2.5 text-sm">
                        {currencyTotals.map(([code, total]) => (
                          <li key={code} className="contents">
                            <span className="text-[var(--on-surface-variant)]">{code}</span>
                            <span className="h-2.5" aria-hidden="true">
                              <span className="block h-full rounded-r bg-[#7a6a45]" style={{ width: `${(total / currencyTotals[0][1]) * 100}%` }} />
                            </span>
                            <span className="text-right tabular-nums">
                              <span className="font-semibold text-[var(--on-surface)]">{formatCurrency(total, resolvedCurrency)}</span>
                              <span className="inline-block w-11 text-xs text-[var(--outline)]">{totalNetWorth > 0 ? Math.round((total / totalNetWorth) * 100) : 0}%</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>

                <section className="glass-card p-4 sm:p-6" aria-label="Your assets">
                  <CardHeader title="Your assets" eyebrow="Select one to edit it" className="!mb-2" />
                  <ul className="ruled-list -mx-2">
                    {assets.map((asset) => {
                      const assetCurrency = normalizeInvestmentCurrency(asset.currency, resolvedCurrency);
                      const isNativeDifferent = assetCurrency !== resolvedCurrency;
                      const color = INVESTMENT_CATEGORY_COLORS[asset.category] || INVESTMENT_CATEGORY_COLORS.Other;
                      const share = !asset.conversion_missing && totalNetWorth > 0 ? Math.round((asset.base_value / totalNetWorth) * 100) : null;
                      return (
                        <li key={asset.id} className="flex items-center gap-1 group">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(asset)}
                            aria-label={`Edit ${asset.name}`}
                            className="flex-1 min-w-0 min-h-[44px] flex items-center justify-between gap-3 px-2 py-3 text-left cursor-pointer hover:bg-white/[0.04] transition-colors"
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <span
                                className="w-9 h-9 rounded-xl hidden min-[22.5rem]:flex items-center justify-center shrink-0"
                                style={{ backgroundColor: `${color}33`, color: `color-mix(in srgb, ${color} 65%, white)` }}
                                aria-hidden="true"
                              >
                                {getAssetIcon(asset.category)}
                              </span>
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold text-[var(--on-surface)] break-words">{asset.name}</span>
                                <span className="block text-xs text-[var(--on-surface-variant)] mt-0.5">
                                  {asset.category}, {asset.is_liquid ? 'easy to reach' : 'long term'}
                                </span>
                              </span>
                            </span>

                            <span className="text-right shrink-0">
                              <span className="block text-sm font-bold tabular-nums text-[var(--on-surface)]">
                                {asset.conversion_missing
                                  ? formatCurrency(asset.market_value, assetCurrency)
                                  : formatCurrency(asset.base_value, resolvedCurrency)}
                              </span>
                              <span className={`block text-xs mt-0.5 ${asset.conversion_missing ? 'text-amber-300' : 'text-[var(--outline)]'}`}>
                                {asset.conversion_missing
                                  ? 'No exchange rate yet'
                                  : isNativeDifferent
                                    ? `${formatCurrency(asset.market_value, assetCurrency)}, ${share}%`
                                    : `${share}%`}
                              </span>
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={deletingId === asset.id}
                            onClick={() => handleDelete(asset)}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 transition-colors opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100 shrink-0 cursor-pointer"
                            aria-label={`Remove ${asset.name}`}
                            title="Remove asset"
                          >
                            <Trash2 size={16} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </div>
            </>
          )}
        </>
      )}

      {/* Add / Edit Asset Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {modalOpen && (
              <div className="fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-4">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={safeCloseModal}
                  className="fixed inset-0 bg-black/70 backdrop-blur-sm"
                />
                <motion.div
                  ref={dialogRef}
                  tabIndex={-1}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="asset-modal-title"
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  className="outline-none relative w-full max-w-md rounded-3xl bg-slate-900 border border-white/15 p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl z-10 space-y-5 max-h-[90dvh] overflow-y-auto overscroll-contain"
                >
                  <div className="flex items-center justify-between ">
                    <h3 id="asset-modal-title" className="card-title">
                      {editingAsset ? 'Edit asset' : 'Add an asset'}
                    </h3>
                    <button
                      type="button"
                      onClick={safeCloseModal}
                      disabled={isSaving}
                      aria-label="Close modal"
                      className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  <form onSubmit={handleSave} noValidate className="space-y-4">
                    <CustomInput
                      label="Name"
                      required
                      value={formData.name}
                      onChange={(e) => {
                        setFormData({ ...formData, name: e.target.value });
                        if (formError) setFormError('');
                      }}
                      placeholder="S&P 500 ETF, emergency savings"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <CustomSelect
                        label="Category"
                        options={[
                          { label: 'Cash', value: 'Cash' },
                          { label: 'Equities (stocks and funds)', value: 'Equities' },
                          { label: 'Retirement', value: 'Retirement' },
                          { label: 'Crypto', value: 'Crypto' },
                          { label: 'Property', value: 'Property' },
                          { label: 'Other', value: 'Other' },
                        ]}
                        value={formData.category}
                        onChange={(val) => setFormData({ ...formData, category: val })}
                      />

                      <CustomSelect
                        label="Currency"
                        options={INVESTMENT_CURRENCY_OPTIONS}
                        value={formCurrency}
                        onChange={(val) => {
                          setFormData({ ...formData, currency: val });
                          if (formError) setFormError('');
                        }}
                      />
                    </div>

                    <CustomNumberInput
                      currency={formCurrency}
                      label={`Current value (${formCurrency})`}
                      min={0}
                      step="0.01"
                      required
                      value={formData.value}
                      onChange={(e) => {
                        setFormData({ ...formData, value: e.target.value });
                        if (formError) setFormError('');
                      }}
                      placeholder="0.00"
                    />

                    <div className="pt-1">
                      <CustomCheckbox
                        checked={formData.isLiquid}
                        onChange={(checked) => setFormData({ ...formData, isLiquid: checked })}
                        label="Easy to reach (you could turn it into cash quickly)"
                      />
                    </div>

                    {formError && (
                      <p
                        role="alert"
                        className="text-xs font-medium text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3.5 py-2.5"
                      >
                        {formError}
                      </p>
                    )}

                    <div className="flex justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={safeCloseModal}
                        disabled={isSaving}
                        className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="flex-1 sm:flex-initial btn-primary min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {isSaving ? 'Saving…' : editingAsset ? 'Save changes' : 'Add asset'}
                      </button>
                    </div>
                  </form>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
