import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

interface FilterSectionProps {
  title: string;
  /** A section with a chosen value starts open too. */
  startsOpen: boolean;
  children: ReactNode;
}

export default function FilterSection({ title, startsOpen, children }: FilterSectionProps) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(startsOpen);
  return (
    <section className="border-b border-base-300 py-1 last:border-b-0" aria-labelledby={id}>
      <h3>
        <button
          id={id}
          type="button"
          className="flex w-full cursor-pointer items-center justify-between py-2.5 text-left text-sm font-semibold"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          {title}
          <ChevronDown className={isOpen ? 'size-4 rotate-180 opacity-70' : 'size-4 opacity-70'} aria-hidden="true" />
        </button>
      </h3>
      {isOpen && <div className="pb-3">{children}</div>}
    </section>
  );
}
