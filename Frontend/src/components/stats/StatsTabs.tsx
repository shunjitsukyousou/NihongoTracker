interface StatsTabsProps<Id extends string> {
  /** A narrow window shows the short label. */
  tabs: readonly { id: Id; label: string; shortLabel?: string }[];
  tab: Id;
  onChange: (tab: Id) => void;
  /** Names the group for screen readers. */
  label?: string;
}

export default function StatsTabs<Id extends string>({ tabs, tab, onChange, label: name = 'Part of the statistics' }: StatsTabsProps<Id>) {
  return (
    <div className="tabs tabs-border flex-nowrap overflow-x-auto overflow-y-hidden border-b border-base-300" role="group" aria-label={name}>
      {tabs.map(({ id, label, shortLabel }) => (
        <button
          key={id}
          type="button"
          aria-pressed={tab === id}
          className={
            tab === id
              ? 'tab tab-active flex-auto px-1 font-semibold whitespace-nowrap sm:flex-none sm:px-3'
              : 'tab flex-auto px-1 font-medium whitespace-nowrap text-base-content/70 sm:flex-none sm:px-3'
          }
          onClick={() => onChange(id)}
        >
          {shortLabel ? (
            <>
              <span className="sm:hidden">{shortLabel}</span>
              <span className="hidden sm:inline">{label}</span>
            </>
          ) : (
            label
          )}
        </button>
      ))}
    </div>
  );
}
