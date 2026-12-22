import { ShieldCheck, AlertTriangle, Flame, AlertCircle } from 'lucide-react';

// Same surfaces as the rest of the app, so the hub reads as part of it
export const CARD = 'glass-card relative overflow-hidden';

export const ROW = 'card-row';

export const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/70';

export const STATUS = {
  'on-track': {
    label: 'On track',
    text: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    bar: 'bg-emerald-400',
    Icon: ShieldCheck,
  },
  watch: {
    label: 'Watch',
    text: 'text-amber-400',
    bg: 'bg-amber-500/10',
    bar: 'bg-amber-400',
    Icon: AlertTriangle,
  },
  over: {
    label: 'Over',
    text: 'text-rose-400',
    bg: 'bg-rose-500/10',
    bar: 'bg-rose-400',
    Icon: Flame,
  },
  none: {
    label: 'No budget',
    text: 'text-slate-400',
    bg: 'bg-white/5',
    bar: 'bg-slate-500',
    Icon: AlertCircle,
  },
  unavailable: {
    label: 'Unavailable',
    text: 'text-slate-400',
    bg: 'bg-white/5',
    bar: 'bg-slate-600',
    Icon: AlertCircle,
  },
};
