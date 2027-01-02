import type { EntryButton } from '../../hooks/useLibraryActions';
import Button from '../ui/Button';
import { ENTRY_BUTTON_STYLES } from './entryButtonStyles';

interface EntryButtonsProps {
  buttons: EntryButton[];
  /** The layout of the main button. */
  className: string;
  /** The second button stands before the main one in a row. */
  isSecondFirst?: boolean;
}

/** The main button of an entry, and its second one as an icon. */
export default function EntryButtons({ buttons: [main, second], className, isSecondFirst = false }: EntryButtonsProps) {
  const extra = second && (
    <Button
      {...ENTRY_BUTTON_STYLES[second.kind]}
      size="sm"
      shape="square"
      className="max-md:w-11"
      loading={second.isLoading}
      aria-label={second.label}
      title={second.label}
      onClick={second.onClick}
    >
      {!second.isLoading && <second.icon className="size-4" aria-hidden="true" />}
    </Button>
  );
  return (
    <>
      {isSecondFirst && extra}
      <Button {...ENTRY_BUTTON_STYLES[main.kind]} size="sm" className={className} loading={main.isLoading} onClick={main.onClick}>
        {!main.isLoading && <main.icon className="size-4" aria-hidden="true" />}
        {main.label}
      </Button>
      {!isSecondFirst && extra}
    </>
  );
}
