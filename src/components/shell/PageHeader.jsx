/**
 * The opening block of every route: the page headline, one line of context, and the page's main
 * actions. The top bar already names the section, so the headline doesn't repeat it.
 * On phones the actions drop below the text at full width.
 */
export default function PageHeader({ title, description, actions, children }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1.5">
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
