import { LayoutDashboard, CreditCard, PieChart, TrendingUp, Target, Sliders, LogOut, Wallet, Plus, Users, ListFilter, FileText, HandCoins } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { supabase } from '../../lib/supabaseClient';

export default function Sidebar({
  userEmail,
  isProMember = true,
  onAddExpense,
  onNavigate,
  revieweeCandidates = [],
  unreadFeedbackCount = 0,
  layoutId = 'nav-active-bar',
}) {
  const handleSignOut = async () => {
    onNavigate?.();
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('Failed to sign out:', err);
    }
  };

  const navSections = [
    {
      label: 'Overview',
      items: [
        { name: 'Dashboard', path: '/', icon: LayoutDashboard },
        { name: 'Transactions', path: '/transactions', icon: ListFilter },
        { name: 'Spending breakdown', path: '/breakdown', icon: PieChart },
        { name: 'Month report', path: '/report', icon: FileText },
        { name: 'Subscriptions', path: '/subscriptions', icon: CreditCard },
      ],
    },
    {
      label: 'Plan',
      items: [
        { name: 'Savings goals', path: '/savings', icon: Target },
        { name: 'Investments', path: '/investments', icon: TrendingUp },
        { name: 'Budget settings', path: '/settings', icon: Sliders },
      ],
    },
    {
      label: 'Share',
      items: [
        { name: 'Split expenses', path: '/splits', icon: HandCoins },
        {
          name: 'Review hub',
          path: '/review-hub',
          to: unreadFeedbackCount > 0 ? '/review-hub?view=mine' : '/review-hub',
          icon: Users,
          badge: unreadFeedbackCount > 0 ? `${unreadFeedbackCount} new` : (revieweeCandidates.length > 0 ? revieweeCandidates.length : null),
        },
      ],
    },
  ];

  return (
    <div className="flex flex-col h-full w-[260px] bg-[var(--surface-container-lowest)] border-r border-[var(--outline-variant)]">
      {/* Brand */}
      <div className="h-16 flex items-center gap-3 px-6 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-[var(--primary)] flex items-center justify-center">
          <Wallet size={18} className="text-[var(--background)]" />
        </div>
        <span className="text-headline-md text-[var(--on-surface)]">
          Luminous
        </span>
      </div>

      {/* Add Expense CTA */}
      <div className="px-4 mb-6 lg:[@media(max-height:50rem)]:mb-3 shrink-0">
        <button
          type="button"
          onClick={onAddExpense}
          className="btn-primary w-full min-h-[46px] py-3 px-4 rounded-xl text-label-md"
          title="Add Expense (Shortcut: E)"
        >
          <Plus size={18} strokeWidth={2.5} />
          <span>Add expense</span>
          <kbd className="ml-1 px-1.5 py-0.5 text-[11px] uppercase font-mono font-bold bg-black/20 rounded border border-white/20 text-[var(--on-primary)] opacity-90">
            E
          </kbd>
        </button>
      </div>

      {/* Nav */}
      <nav aria-label="Main" className="flex-1 px-3 pb-4 overflow-y-auto overscroll-contain space-y-5 lg:[@media(max-height:50rem)]:space-y-3">
        {navSections.map((section) => (
          <div key={section.label}>
            <p className="px-4 mb-1.5 text-xs font-semibold text-[var(--outline)]">
              {section.label}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const targetPath = item.to || item.path;
                return (
                  <NavLink
                    key={item.name}
                    to={targetPath}
                    end={targetPath === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `group/nav flex items-center gap-3 pl-4 pr-3 py-2.5 min-h-[44px] lg:[@media(max-height:50rem)]:py-1.5 lg:[@media(max-height:50rem)]:min-h-[38px] rounded-xl text-label-md transition-colors duration-200 relative overflow-hidden ${
                        isActive
                          ? 'bg-[rgba(226,189,107,0.12)] text-[var(--on-surface)] font-semibold'
                          : 'text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-white/[0.04]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.div
                            layoutId={layoutId}
                            className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--primary)]"
                            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                          />
                        )}
                        <item.icon
                          size={18}
                          className={`shrink-0 transition-colors ${isActive ? 'text-[var(--primary)]' : 'text-[var(--outline)] group-hover/nav:text-[var(--on-surface-variant)]'}`}
                        />
                        <span className="flex-1">{item.name}</span>
                        {item.badge ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--primary)] text-[var(--on-primary)] tabular-nums">
                            {item.badge}
                          </span>
                        ) : null}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-4 lg:[@media(max-height:50rem)]:pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[var(--outline-variant)] shrink-0">
        <div className="flex items-center gap-3 mb-4 lg:[@media(max-height:50rem)]:mb-1 px-2">
          <div className="w-8 h-8 rounded-full shrink-0 bg-[var(--primary-container)] flex items-center justify-center text-[var(--on-primary)] text-label-md font-bold">
            {userEmail?.[0]?.toUpperCase() || 'U'}
          </div>
          <div className="flex-1 min-w-0 flex items-center gap-2">
            <p title={userEmail} className="text-label-md leading-snug text-[var(--on-surface)] line-clamp-2 [overflow-wrap:anywhere]">{userEmail}</p>
            {isProMember && (
              <span className="text-[11px]  px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-bold">
                Pro
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex items-center gap-2 w-full min-h-[44px] px-3 py-2 text-label-md text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-[rgba(255,255,255,0.05)] rounded-lg transition-colors"
        >
          <LogOut size={16} />
          Sign out
        </button>
      </div>
    </div>
  );
}
