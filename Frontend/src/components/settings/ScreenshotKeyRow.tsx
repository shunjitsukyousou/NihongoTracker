import { useMutation, useQueryClient } from '@tanstack/react-query';
import { setScreenshotKeyFn } from '../../api/gamePicturesApi';
import { SCREENSHOT_KEY, useScreenshotKey } from '../../hooks/useScreenshotKey';
import { getApiErrorMessage } from '../../utils/apiError';
import KeyRecorder from './KeyRecorder';

/** The key that takes a picture while a linked game has the focus. The server keeps it. */
export default function ScreenshotKeyRow() {
  const queryClient = useQueryClient();
  const { data } = useScreenshotKey();
  const save = useMutation({
    mutationFn: setScreenshotKeyFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SCREENSHOT_KEY }),
  });
  if (!data?.isSupported) return null;

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-60 flex-1">
          <span className="font-medium">Screenshot</span>
          <span className="block text-sm text-base-content/70">
            Works while a linked game has the focus. The pictures stay on this computer, out of the sync and the backups.
          </span>
        </span>
        <KeyRecorder name="screenshot key" value={data.key} onChange={(key) => save.mutate(key)} onStart={save.reset} />
      </div>
      {(save.error || data.isTaken) && (
        <p role="alert" className="mt-1 text-sm text-error">
          {save.error ? getApiErrorMessage(save.error) : 'Another program uses this key. Choose another one.'}
        </p>
      )}
    </li>
  );
}
