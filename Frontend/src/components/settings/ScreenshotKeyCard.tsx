import { useState, type KeyboardEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera } from 'lucide-react';
import { getScreenshotKeyFn, setScreenshotKeyFn } from '../../api/gamePicturesApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { getApiErrorMessage } from '../../utils/apiError';
import { shortcutOf } from '../../utils/keybindings';
import Button from '../ui/Button';

const queryKey = ['programs', 'screenshot-key'];

/** The key that takes a picture while a linked game has the focus. */
export default function ScreenshotKeyCard() {
  const status = useProgramStatus();
  const queryClient = useQueryClient();
  const [isRecording, setRecording] = useState(false);
  const { data } = useQuery({ queryKey, queryFn: getScreenshotKeyFn, enabled: Boolean(status), staleTime: 0 });
  const save = useMutation({
    mutationFn: setScreenshotKeyFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
  if (!data?.isSupported) return null;

  const record = (event: KeyboardEvent) => {
    if (!isRecording || event.key === 'Tab') return;
    // Without this, the press also runs the shortcut that has these keys now.
    event.preventDefault();
    event.stopPropagation();
    const shortcut = event.key === 'Escape' ? null : shortcutOf(event.nativeEvent);
    if (shortcut) save.mutate(shortcut);
    if (shortcut || event.key === 'Escape') setRecording(false);
  };

  return (
    <section className="card surface" aria-labelledby="screenshot-key">
      <div className="card-body gap-4">
        <div>
          <h2 id="screenshot-key" className="card-title">
            <Camera className="size-5 text-primary" />
            Screenshot key
          </h2>
          <p className="text-sm text-base-content/70">
            It works while a linked game has the focus, and the picture goes to the page of its title. The pictures stay on this
            computer, out of the sync and the backups.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={isRecording ? 'btn btn-primary btn-sm min-w-36' : 'btn btn-outline btn-sm min-w-36'}
            aria-label={isRecording ? 'Press the new keys for pictures' : `Change the screenshot key, now ${data.key ?? 'off'}`}
            onClick={() => {
              save.reset();
              setRecording(true);
            }}
            onKeyDown={record}
            onBlur={() => setRecording(false)}
          >
            {isRecording ? 'Press keys...' : (data.key?.split('+').join(' + ') ?? 'Off')}
          </button>
          {data.key && (
            <Button size="sm" appearance="ghost" onClick={() => save.mutate(null)}>Turn off</Button>
          )}
        </div>
        {(save.error || data.isTaken) && (
          <p role="alert" className="text-sm text-error">
            {save.error ? getApiErrorMessage(save.error) : 'Another program uses this key. Choose another one.'}
          </p>
        )}
      </div>
    </section>
  );
}
