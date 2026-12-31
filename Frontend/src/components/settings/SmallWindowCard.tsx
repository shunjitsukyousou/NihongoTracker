import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PictureInPicture2 } from 'lucide-react';
import { getSmallWindowSettingsFn, setSmallWindowSettingsFn } from '../../api/smallWindowApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { useShowsSpeed } from '../../hooks/useShowsSpeed';
import { getApiErrorMessage } from '../../utils/apiError';
import { saveShowsSpeed } from '../../utils/smallWindow';
import KeyRecorder from './KeyRecorder';

const queryKey = ['programs', 'small-window'];

/** When the small timer window opens, what it shows, and the key that makes it see-through. */
export default function SmallWindowCard() {
  const status = useProgramStatus();
  const queryClient = useQueryClient();
  const hasSpeed = useShowsSpeed();
  const { data } = useQuery({ queryKey, queryFn: getSmallWindowSettingsFn, enabled: Boolean(status), staleTime: 0 });
  const save = useMutation({
    mutationFn: setSmallWindowSettingsFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
  if (!data?.isSupported) return null;

  return (
    <section className="card surface" aria-labelledby="small-window">
      <div className="card-body gap-4">
        <h2 id="small-window" className="card-title">
          <PictureInPicture2 className="size-5 text-primary" />
          Small timer window
        </h2>
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span className="font-medium">Open and close it with a linked game</span>
          <input
            type="checkbox"
            className="toggle toggle-primary"
            checked={data.opens}
            disabled={save.isPending}
            onChange={(event) => save.mutate({ opens: event.target.checked })}
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span className="font-medium">Show the reading speed</span>
          <input
            type="checkbox"
            className="toggle toggle-primary"
            checked={hasSpeed}
            onChange={(event) => saveShowsSpeed(event.target.checked)}
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span>
            <span className="font-medium">See-through key</span>
            <span className="block text-sm text-base-content/70">
              The game then gets your clicks through the window. The same key brings the window back.
            </span>
          </span>
          <KeyRecorder name="see-through key" value={data.key} onChange={(key) => save.mutate({ key })} onStart={save.reset} />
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
