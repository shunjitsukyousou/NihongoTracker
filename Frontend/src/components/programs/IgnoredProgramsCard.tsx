import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { EyeOff } from 'lucide-react';
import Button from '../ui/Button';
import { getIgnoredProgramsFn, restoreProgramFn } from '../../api/programsApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { getApiErrorMessage } from '../../utils/apiError';

/** Programs that the user marked as not a game. Shown only when the app can detect games. */
export default function IgnoredProgramsCard() {
  const { t } = useTranslation('desktop');
  const queryClient = useQueryClient();
  const status = useProgramStatus();
  const ignored = useQuery({
    queryKey: ['programs', 'ignored'],
    queryFn: getIgnoredProgramsFn,
    enabled: Boolean(status?.tracking),
    meta: { persist: false },
  });

  const restore = useMutation({
    mutationFn: restoreProgramFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['programs'] }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  if (!status?.tracking || !ignored.data) return null;

  return (
    <div className="card surface">
      <div className="card-body gap-3">
        <h2 className="card-title">
          <EyeOff className="size-5 text-primary" />
          {t('programs.ignored.title')}
        </h2>
        {ignored.data.length === 0 ? (
          <p className="text-sm text-base-content/70">{t('programs.ignored.empty')}</p>
        ) : (
          <ul className="space-y-2">
            {ignored.data.map((program) => (
              <li key={program._id} className="surface-muted flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0 truncate text-sm" title={program._id}>{program.process}</span>
                <Button size="sm" disabled={restore.isPending} onClick={() => restore.mutate(program._id)}>
                  {t('programs.ignored.restore')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
