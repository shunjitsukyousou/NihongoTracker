import type { BookSource } from '../hooks/useBookSource';
import DropdownSelect from './ui/DropdownSelect';

interface BookSourceSelectProps {
  value: BookSource;
  onChange: (source: BookSource) => void;
  className?: string;
}

export default function BookSourceSelect({ value, onChange, className }: BookSourceSelectProps) {
  return (
    <DropdownSelect
      aria-label="Book source"
      className={className}
      value={value}
      onChange={(event) => onChange(event.target.value as BookSource)}
    >
      <option value="auto">Automatic</option>
      <option value="open-library">Open Library</option>
      <option value="google-books">Google Books</option>
    </DropdownSelect>
  );
}
