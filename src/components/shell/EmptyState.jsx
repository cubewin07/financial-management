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
      title: 'No spending yet this month',
      description: 'Add an expense to see where your money goes.',
      icon: PieChart,
      color: 'var(--primary)',
      accentBg: 'rgba(226,189,107,0.12)',
    },
    transactions: {
      title: 'No transactions yet',
      description: 'Expenses you add this month show up here.',
      icon: Receipt,
      color: 'var(--secondary)',
      accentBg: 'rgba(95,174,140,0.12)',
    },
    subscriptions: {
      title: 'No active subscriptions',
      description: 'Add a recurring bill to see when it charges next.',
      icon: CreditCard,
      color: 'var(--info)',
      accentBg: 'rgba(169,189,227,0.12)',
    },
    default: {
      title: 'Nothing here yet',
      description: 'Records appear here once you add them.',
      icon: FolderOpen,
      color: 'var(--primary)',
      accentBg: 'rgba(226,189,107,0.12)',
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
        className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
        style={{
          backgroundColor: config.accentBg,
          color: config.color,
        }}
      >
        <DisplayIcon size={20} />
      </div>

      {/* Title & Description */}
      <h2 className="card-title mb-1.5">
        {displayTitle}
      </h2>
      <p className="text-sm text-[var(--on-surface-variant)] max-w-xs mb-4">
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
