/**
 * The opening block of every route: a small eyebrow, the page headline, one line of context,
 * and the page's main actions. On phones the actions drop below the text at full width.
 */
export default function PageHeader({ eyebrow, title, description, actions, children }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        {eyebrow ? (
          <p className="page-eyebrow">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] shadow-[0_0_8px_var(--primary)]" aria-hidden="true" />
            {eyebrow}
          </p>
        ) : null}
        <h2 className="page-title">{title}</h2>
        {description ? <p className="page-lede">{description}</p> : null}
        {children}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 [&>*]:flex-1 sm:[&>*]:flex-initial">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
