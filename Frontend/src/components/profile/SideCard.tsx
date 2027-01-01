import type { ReactNode } from 'react';

export const SIDE_LINK = 'link-hover text-sm text-base-content/70';

/** A card beside the activity of the profile, with one action at the right of its title. */
export default function SideCard({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="surface p-4 sm:p-5" aria-label={title}>
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
