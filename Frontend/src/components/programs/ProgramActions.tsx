import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { MonitorPlay, Settings2 } from 'lucide-react';
import Button from '../ui/Button';
import ProgramModal from './ProgramModal';
import type { IMediaDocument } from '../../types';
import { getProgramFn, launchProgramFn } from '../../api/programsApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { useProgramStatus } from '../../hooks/useProgramStatus';

/** The Launch button of a media page. It shows only in the app on the computer. */
export default function ProgramActions({ media }: { media: IMediaDocument }) {
  const { t } = useTranslation('desktop');
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const status = useProgramStatus();

  const program = useQuery({
    queryKey: ['programs', media.type, media.contentId],
    queryFn: () => getProgramFn(media.type, media.contentId),
    enabled: Boolean(status),
    meta: { persist: false },
  });

  const launch = useMutation({
    mutationFn: () => launchProgramFn(media.type, media.contentId),
    onSuccess: (launched) => {
      queryClient.setQueryData(['programs', media.type, media.contentId], launched);
      toast.success(t('programs.launched', { name: media.title.contentTitleNative }));
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  if (!status || program.isPending) return null;
  const linked = program.data ?? null;

  return (
    <>
      {linked ? (
        <div className="join w-full">
          <Button
            className="join-item flex-1"
            variant="accent"
            loading={launch.isPending}
            onClick={() => launch.mutate()}
          >
            <MonitorPlay className="size-4" />
            {t('programs.launch')}
          </Button>
          <Button
            className="join-item"
            variant="accent"
            appearance="outline"
            shape="square"
            aria-label={t('programs.edit')}
            title={t('programs.edit')}
            onClick={() => setEditing(true)}
          >
            <Settings2 className="size-4" />
          </Button>
        </div>
      ) : (
        <Button appearance="outline" block onClick={() => setEditing(true)}>
          <MonitorPlay className="size-4" />
          {t('programs.link')}
        </Button>
      )}
      <ProgramModal
        open={editing}
        onClose={() => setEditing(false)}
        media={media}
        program={linked}
        canPick={status.canPick}
        tracking={status.tracking}
      />
    </>
  );
}
