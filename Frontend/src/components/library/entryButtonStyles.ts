import type { EntryButton } from '../../hooks/useLibraryActions';
import type { ButtonStyleProps } from '../ui/buttons';

/** The look of each action, which is the same in the library and on the page of a title. */
export const ENTRY_BUTTON_STYLES: Record<EntryButton['kind'], Pick<ButtonStyleProps, 'variant' | 'appearance'>> = {
  launch: { variant: 'accent' },
  link: { variant: 'primary' },
  choose: { appearance: 'outline' },
  addLink: { appearance: 'ghost' },
};
