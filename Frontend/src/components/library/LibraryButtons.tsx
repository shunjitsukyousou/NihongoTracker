import { Settings2 } from 'lucide-react';
import { useTitleEntry } from '../../hooks/useLibrary';
import { useLibraryActions } from '../../hooks/useLibraryActions';
import type { IMediaDocument } from '../../types';
import { whereText } from '../../utils/library';
import Button from '../ui/Button';
import { ENTRY_BUTTON_STYLES } from './entryButtonStyles';

/** The buttons of the library on the page of a title. `useTitleActions` adds a title to the library. */
export default function LibraryButtons({ media }: { media: IMediaDocument }) {
  const { status, entry } = useTitleEntry(media);
  const actions = useLibraryActions(status);
  if (!status || !entry) return null;
  const [main, second] = actions.buttonsOf(entry);
  const where = whereText(entry);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="join w-full">
        <Button {...ENTRY_BUTTON_STYLES[main.kind]} className="join-item flex-1 px-2" loading={main.isLoading} onClick={main.onClick}>
          {!main.isLoading && <main.icon className="size-4" aria-hidden="true" />}
          {main.label}
        </Button>
        <Button
          className="join-item"
          variant={ENTRY_BUTTON_STYLES[main.kind].variant}
          appearance="outline"
          shape="square"
          aria-label="Edit in library"
          title="Edit in library"
          onClick={() => actions.edit(entry)}
        >
          <Settings2 className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {second && (
        <Button size="sm" appearance="ghost" loading={second.isLoading} onClick={second.onClick}>
          {!second.isLoading && <second.icon className="size-4" aria-hidden="true" />}
          {second.label}
        </Button>
      )}
      <p className={`text-center text-xs ${where.isWarning ? 'text-warning' : 'text-base-content/70'}`}>{where.text}</p>
      {actions.dialogs}
    </div>
  );
}
