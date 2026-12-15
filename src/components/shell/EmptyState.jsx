import { motion } from 'framer-motion';
import { FolderOpen, PieChart, Receipt, CreditCard, Plus } from 'lucide-react';

export default function EmptyState({
  type = 'default',
  title,
  description,
  actionLabel,
  onAction,
  action,
  icon: Icon,
}) {
  const defaultConfigs = {
    category: {
      title: 'No Category Data Yet',
      description: 'Add expenses this month to visualize your category breakdown.',
      icon: PieChart,
      color: 'var(--primary)',
      accentBg: 'rgba(226,189,107,0.12)',
      borderColor: 'rgba(226,189,107,0.25)',
    },
    transactions: {
      title: 'No Recent Transactions',
      description: 'Your logged purchases and payments for this month will appear here.',
      icon: Receipt,
      color: 'var(--secondary)',
      accentBg: 'rgba(95,174,140,0.12)',
      borderColor: 'rgba(95,174,140,0.25)',
    },
    subscriptions: {
      title: 'No Active Subscriptions',
      description: 'Track recurring monthly bills, software, and streaming services.',
      icon: CreditCard,
      color: 'var(--tertiary)',
      accentBg: 'rgba(242,163,141,0.12)',
      borderColor: 'rgba(242,163,141,0.25)',
    },
    default: {
      title: 'No Data Available',
      description: 'There are no records to display at this time.',
      icon: FolderOpen,
      color: 'var(--primary)',
      accentBg: 'rgba(226,189,107,0.12)',
      borderColor: 'rgba(226,189,107,0.25)',
    },
  };

  const config = defaultConfigs[type] || defaultConfigs.default;
  const displayTitle = title || config.title;
  const displayDescription = description || config.description;
  const DisplayIcon = Icon || config.icon;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex flex-col items-center justify-center text-center max-w-sm mx-auto w-full relative p-4 z-10"
    >
      <div
        className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
        style={{
          backgroundColor: config.accentBg,
          border: `1px solid ${config.borderColor}`,
          color: config.color,
        }}
      >
        <DisplayIcon size={24} />
      </div>

      {/* Title & Description */}
      <h2 className="text-headline-md text-[var(--on-surface)] font-bold mb-1.5 tracking-tight">
        {displayTitle}
      </h2>
      <p className="text-label-md text-[var(--on-surface-variant)] max-w-xs mb-4 leading-relaxed">
        {displayDescription}
      </p>

      {/* Action Button / Custom Action */}
      {action ? (
        <div className="pt-2">{action}</div>
      ) : actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="btn-primary min-h-[44px] py-2 px-4 text-label-md inline-flex items-center gap-2 transition-all cursor-pointer"
        >
          <Plus size={16} />
          {actionLabel}
        </button>
      ) : null}
    </motion.div>
  );
}
