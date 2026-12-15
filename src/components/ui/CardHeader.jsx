import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Title row shared by dashboard cards. Titles wrap instead of truncating, and the optional
 * link sits on the right with a 44px touch target on phones.
 */
export default function CardHeader({ title, eyebrow, badge, linkTo, linkLabel, aside, className = '' }) {
  return (
    <div className={`flex items-start justify-between gap-3 mb-4 relative z-10 ${className}`}>
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="card-title">{title}</h3>
          {badge}
        </div>
        {eyebrow ? <p className="card-eyebrow mt-0.5">{eyebrow}</p> : null}
      </div>
      {aside}
      {linkTo ? (
        <Link
          to={linkTo}
          className="group/link shrink-0 inline-flex items-center gap-0.5 min-h-[44px] sm:min-h-[32px] -my-2 sm:-my-1 px-2.5 -mr-2 rounded-lg text-label-sm font-semibold text-[var(--primary)] hover:text-white hover:bg-white/[0.05] transition-colors"
        >
          {linkLabel}
          <ChevronRight size={14} className="transition-transform group-hover/link:translate-x-0.5" />
        </Link>
      ) : null}
    </div>
  );
}
