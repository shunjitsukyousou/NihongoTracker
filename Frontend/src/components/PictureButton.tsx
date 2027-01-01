import { use, useRef, useState } from 'react';
import { Copy, Download, ImageDown } from 'lucide-react';
import { toast } from 'react-toastify';
import { PictureDetails } from '../contexts/pictureDetails';
import { useTimezone } from '../hooks/useTimezone';
import { pictureFileName, takePicture } from '../utils/chartPicture';
import { downloadFile } from '../utils/downloadFile';
import { dayText } from '../utils/period';
import { getDayKeyInTimezone, shiftByDayStart } from '../utils/timezone';
import ActionMenu from './ui/ActionMenu';
import { buttonClass } from './ui/buttons';
import Spinner from './ui/Spinner';

interface PictureButtonProps {
  /** The name of the chart. The picture shows it when the card has no heading with it. */
  title: string;
  /** In place of the details that the page gives. */
  details?: string[];
  className?: string;
}

/** Saves or copies the card around it as an image. `data-picture` marks one part of a card. Mark a control that the image must not show with `data-no-picture`. A `btn` shows only with `aria-pressed`. */
export default function PictureButton({ title, details, className = '' }: PictureButtonProps) {
  const pageDetails = use(PictureDetails);
  const { timezone, dayStartHour } = useTimezone();
  const place = useRef<HTMLSpanElement>(null);
  const [isBusy, setIsBusy] = useState(false);
  // The page of a phone has no clipboard, so it only saves the file.
  const canCopy = Boolean(navigator.clipboard?.write) && 'ClipboardItem' in window;

  const run = async (finish: (image: Promise<Blob>, fileName: string) => Promise<void> | void) => {
    const card = place.current?.closest<HTMLElement>('[data-picture], .surface');
    if (!card || isBusy) return;
    setIsBusy(true);
    const today = getDayKeyInTimezone(shiftByDayStart(new Date(), dayStartHour), timezone);
    try {
      await finish(
        takePicture(card, { title, details: details ?? pageDetails, source: `NihongoTracker, ${dayText(today)}` }),
        pictureFileName(title, today),
      );
    } catch {
      toast.error('Could not create the image. Try again.');
    } finally {
      setIsBusy(false);
    }
  };
  const save = () => void run(async (image, fileName) => downloadFile(await image, fileName));
  const copy = () =>
    void run(async (image) => {
      // The browser allows a copy only during the press, so it gets the image before it is ready.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
      toast.success('Image copied');
    });

  const label = `Picture of ${title}`;
  const look = buttonClass({ appearance: 'ghost', size: 'sm', shape: 'square', className: 'text-base-content/70' });
  const icon = isBusy ? <Spinner size="xs" /> : <ImageDown className="h-4 w-4" aria-hidden="true" />;
  return (
    <span ref={place} data-no-picture className={`-my-1 -mr-1 shrink-0 ${className}`}>
      {canCopy ? (
        <ActionMenu
          label={label}
          actions={[
            { label: 'Save image', icon: Download, onSelect: save, disabled: isBusy },
            { label: 'Copy image', icon: Copy, onSelect: copy, disabled: isBusy },
          ]}
          trigger={{ className: look, label, content: icon }}
        />
      ) : (
        <button type="button" className={look} aria-label={label} title="Save image" onClick={save} disabled={isBusy}>
          {icon}
        </button>
      )}
    </span>
  );
}
