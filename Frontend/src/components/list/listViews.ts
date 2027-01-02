import { LayoutGrid, LayoutList, Table, type LucideIcon } from 'lucide-react';

export type ListView = 'grid' | 'list' | 'table';

export const LIST_VIEWS: { value: ListView; label: string; icon: LucideIcon }[] = [
  { value: 'grid', label: 'Grid', icon: LayoutGrid },
  { value: 'list', label: 'List', icon: LayoutList },
  { value: 'table', label: 'Table', icon: Table },
];
