import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera } from 'lucide-react';
import { getScreenshotKeyFn, setScreenshotKeyFn } from '../../api/gamePicturesApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { getApiErrorMessage } from '../../utils/apiError';
import KeyRecorder from './KeyRecorder';

const queryKey = ['programs', 'screenshot-key'];

/** The key that takes a picture while a linked game has the focus. */
export default function ScreenshotKeyCard() {
  const status = useProgramStatus();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey, queryFn: getScreenshotKeyFn, enabled: Boolean(status), staleTime: 0 });
  const save = useMutation({
    mutationFn: setScreenshotKeyFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
  if (!data?.isSupported) return null;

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
        <KeyRecorder name="screenshot key" value={data.key} onChange={(key) => save.mutate(key)} onStart={save.reset} />
        {(save.error || data.isTaken) && (
          <p role="alert" className="text-sm text-error">
            {save.error ? getApiErrorMessage(save.error) : 'Another program uses this key. Choose another one.'}
          </p>
        )}
      </div>
    </section>
  );
}
