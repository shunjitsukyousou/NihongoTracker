import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { MonitorPlay, Settings2 } from 'lucide-react';
import Button from '../ui/Button';
import ProgramModal from './ProgramModal';
import type { IMediaDocument } from '../../types';
import { launchProgramFn } from '../../api/programsApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { useTitleProgram } from '../../hooks/useTitleProgram';

/** The Launch button of a title with a program. `TitleMenu` links the first one. */
export default function ProgramActions({ media }: { media: IMediaDocument }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const { status, program } = useTitleProgram(media);

  const launch = useMutation({
    mutationFn: () => launchProgramFn(media.type, media.contentId),
    onSuccess: (launched) => {
      queryClient.setQueryData(['programs', media.type, media.contentId], launched);
      toast.success(`${media.title.contentTitleNative} started`);
      if (launched.chibipopError) toast.warn(`chibipop did not start. ${launched.chibipopError}`);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  if (!status || !program) return null;

  return (
    <>
      <div className="join w-full">
        <Button
          className="join-item flex-1"
          variant="accent"
          loading={launch.isPending}
          onClick={() => launch.mutate()}
        >
          <MonitorPlay className="size-4" />
          Launch
        </Button>
        <Button
          className="join-item"
          variant="accent"
          appearance="outline"
          shape="square"
          aria-label="Edit program"
          title="Edit program"
          onClick={() => setEditing(true)}
        >
          <Settings2 className="size-4" />
        </Button>
      </div>
      <ProgramModal
        open={editing}
        onClose={() => setEditing(false)}
        media={media}
        program={program}
        canPick={status.canPick}
        tracking={status.tracking}
      />
    </>
  );
}
