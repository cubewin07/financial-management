import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { FOCUS } from './styles';

export default function FilterBar({
  state = {},
  onChange,
  categories = [],
  needsReviewCount = 0,
}) {
  const {
    filterType = 'all', // 'all' | 'needs-review' | 'has-comments'
    categoryFilter = 'all',
    searchQuery = '',
  } = state;

  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const handleFilterTypeClick = (type) => {
    onChange({ ...state, filterType: type });
  };

  const handleCategoryClick = (cat) => {
    const nextCat = categoryFilter === cat ? 'all' : cat;
    onChange({ ...state, categoryFilter: nextCat });
  };

  const handleSearchChange = (query) => {
    onChange({ ...state, searchQuery: query });
  };

  const hasActiveSearch = Boolean(searchQuery.trim());

  const clearSearch = () => {
    onChange({ ...state, searchQuery: '' });
    setMobileSearchOpen(false);
  };

  return (
    <div className="py-2.5 bg-[#0e0a14]/90 backdrop-blur-xl border-b border-white/[0.04]">
      {/* Mobile expanded search */}
      {mobileSearchOpen && (
        <div className="flex lg:hidden items-center gap-2 px-1">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              aria-label="Search transactions"
              autoFocus
              placeholder="Search notes, categories..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  clearSearch();
                }
              }}
              className={`w-full h-11 pl-9 pr-11 rounded-full bg-white/[0.08] border border-white/10 text-base sm:text-xs text-white placeholder-slate-400 ${FOCUS}`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="absolute right-0 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-full text-slate-400 hover:text-white cursor-pointer"
                aria-label="Clear search query"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={clearSearch}
            className={`h-11 px-3 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer ${FOCUS}`}
          >
            Cancel
          </button>
        </div>
      )}

      <div className={mobileSearchOpen ? 'hidden lg:flex items-center justify-between gap-3' : 'flex items-center justify-between gap-3'}>
          {/* Left search toggle button for mobile (44x44px touch target) */}
          <button
            type="button"
            onClick={() => setMobileSearchOpen(true)}
            aria-label={hasActiveSearch ? `Open search (active: ${searchQuery.trim()})` : 'Open search'}
            className={`relative lg:hidden flex items-center justify-center w-11 h-11 rounded-full border shrink-0 transition-colors ${FOCUS} ${
              hasActiveSearch
                ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-300'
                : 'bg-white/[0.06] border-white/[0.08] text-slate-300 hover:text-white'
            }`}
          >
            <Search size={15} />
            {hasActiveSearch && (
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 w-2 h-2 rounded-full bg-cyan-400"
              />
            )}
          </button>

          {/* Horizontal chip scroller */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 snap-x scrollbar-none flex-1 -mx-1 px-1">
            {/* Status filters */}
            <button
              type="button"
              aria-pressed={filterType === 'all'}
              onClick={() => handleFilterTypeClick('all')}
              className={`snap-start min-h-[44px] sm:min-h-0 h-11 sm:h-9 px-3.5 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer ${FOCUS} ${
                filterType === 'all'
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/70 shadow-[0_0_12px_rgba(0,238,252,0.2)]'
                  : 'bg-white/[0.04] text-slate-400 hover:text-slate-200 border border-white/[0.05]'
              }`}
            >
              All
            </button>

            <button
              type="button"
              aria-pressed={filterType === 'needs-review'}
              onClick={() => handleFilterTypeClick('needs-review')}
              className={`snap-start min-h-[44px] sm:min-h-0 h-11 sm:h-9 px-3.5 rounded-full text-xs font-semibold shrink-0 transition-all flex items-center gap-1.5 cursor-pointer ${FOCUS} ${
                filterType === 'needs-review'
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/70 shadow-[0_0_12px_rgba(0,238,252,0.2)]'
                  : 'bg-white/[0.04] text-slate-400 hover:text-slate-200 border border-white/[0.05]'
              }`}
            >
              <span>Needs review</span>
              {needsReviewCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/20 text-amber-300">
                  {needsReviewCount}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-pressed={filterType === 'has-comments'}
              onClick={() => handleFilterTypeClick('has-comments')}
              className={`snap-start min-h-[44px] sm:min-h-0 h-11 sm:h-9 px-3.5 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer ${FOCUS} ${
                filterType === 'has-comments'
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/70 shadow-[0_0_12px_rgba(0,238,252,0.2)]'
                  : 'bg-white/[0.04] text-slate-400 hover:text-slate-200 border border-white/[0.05]'
              }`}
            >
              Has comments
            </button>

            {/* Separator if categories exist */}
            {categories.length > 0 && (
              <span className="w-px h-5 bg-white/10 shrink-0 mx-1" aria-hidden="true" />
            )}

            {/* Category chips */}
            {categories.map((cat) => {
              const isSelected = categoryFilter === cat;

              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleCategoryClick(cat)}
                  className={`snap-start min-h-[44px] sm:min-h-0 h-11 sm:h-9 px-3 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer ${FOCUS} ${
                    isSelected
                      ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/70'
                      : 'bg-white/[0.03] text-slate-400 hover:text-slate-200 border border-white/[0.04]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Desktop persistent search input */}
          <div className="hidden lg:block relative w-[220px] shrink-0">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              aria-label="Search transactions"
              placeholder="Search transactions..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              className={`w-full h-9 pl-8 pr-7 rounded-full bg-white/[0.06] border border-white/10 text-xs text-white placeholder-slate-400 ${FOCUS}`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-white"
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
    </div>
  );
}
