import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppWindow, MonitorPlay, Plus, Settings2 } from 'lucide-react';
import PageContainer from '../components/ui/PageContainer';
import Button from '../components/ui/Button';
import { PageLoader } from '../components/ui/Spinner';
import QueryError from '../components/ui/QueryError';
import OfflineImage from '../components/OfflineImage';
import ProgramEditorModal from '../components/programs/ProgramEditorModal';
import { CUSTOM_PROGRAM, getProgramsFn, launchProgramFn, type IProgram } from '../api/programsApi';
import { useProgramStatus } from '../hooks/useProgramStatus';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { getApiErrorMessage } from '../utils/apiError';
import { getLogTypeLabelKey } from '../utils/logTypes';
import { isMobileApp } from '../utils/nativeRuntime';
import { useUserDataStore } from '../store/userData';

/** All programs of this computer: titles and programs with a custom name. */
export default function ProgramsScreen() {
  const { t } = useTranslation('desktop');
  const { t: tCommon } = useTranslation('common');
  const queryClient = useQueryClient();
  const { formatDateTime } = useDateFormatting();
  const status = useProgramStatus();
  const blurAdult = useUserDataStore((store) => store.user?.settings?.blurAdultContent ?? true);
  const [editing, setEditing] = useState<IProgram | null | undefined>(undefined);

  const programs = useQuery({
    queryKey: ['programs', 'list'],
    queryFn: getProgramsFn,
    enabled: Boolean(status),
    meta: { persist: false },
  });

  const launch = useMutation({
    mutationFn: (program: IProgram) => launchProgramFn(program.type, program.mediaId),
    onSuccess: (program) => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      toast.success(t('programs.launched', { name: program.media.title.contentTitleNative }));
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  if (isMobileApp()) return <Navigate to="/" replace />;
  if (!status) return <PageLoader />;

  const typeLabel = (program: IProgram) => {
    const key = getLogTypeLabelKey(program.type === CUSTOM_PROGRAM ? (program.logType ?? 'other') : program.type);
    return key ? tCommon(key) : program.type;
  };

  return (
    <PageContainer width="lg" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
          <MonitorPlay className="size-7 text-primary" />
          {t('programs.library.title')}
        </h1>
        <Button variant="primary" onClick={() => setEditing(null)}>
          <Plus className="size-4" />
          {t('programs.library.add')}
        </Button>
      </div>

      {programs.isPending ? (
        <PageLoader />
      ) : programs.isError ? (
        <QueryError error={programs.error} onRetry={() => void programs.refetch()} />
      ) : programs.data.length === 0 ? (
        <p className="surface-muted p-6 text-center text-sm text-base-content/70">{t('programs.library.empty')}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {programs.data.map((program) => {
            const isCustom = program.type === CUSTOM_PROGRAM;
            const title = program.media.title.contentTitleNative;
            return (
              <li key={program._id} className="card surface">
                <div className="card-body flex-row items-center gap-3 p-4">
                  {program.media.contentImage ? (
                    <OfflineImage
                      src={program.media.contentImage}
                      alt=""
                      className={`h-20 w-14 shrink-0 rounded-box object-cover ${program.media.isAdult && blurAdult ? 'blur-sm' : ''}`}
                    />
                  ) : (
                    <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded-box bg-base-300">
                      <AppWindow className="size-6 text-base-content/70" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    {isCustom ? (
                      <p className="truncate font-semibold" title={title}>{title}</p>
                    ) : (
                      <Link to={`/${program.type}/${program.mediaId}`} className="link-hover block truncate font-semibold" title={title}>
                        {title}
                      </Link>
                    )}
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="badge badge-ghost badge-sm">{typeLabel(program)}</span>
                      {isCustom && <span className="badge badge-outline badge-sm">{t('programs.library.custom')}</span>}
                      {!program.track && <span className="badge badge-ghost badge-sm">{t('programs.library.notTracked')}</span>}
                    </div>
                    <p className="truncate text-xs text-base-content/70" title={program.path}>{program.processName || program.path}</p>
                    {program.launchedAt && (
                      <p className="text-xs text-base-content/70">
                        {t('programs.library.lastLaunched', { date: formatDateTime(program.launchedAt) })}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col gap-2">
                    <Button
                      size="sm"
                      variant="accent"
                      loading={launch.isPending && launch.variables?._id === program._id}
                      onClick={() => launch.mutate(program)}
                    >
                      {t('programs.launch')}
                    </Button>
                    <Button size="sm" appearance="ghost" onClick={() => setEditing(program)}>
                      <Settings2 className="size-4" />
                      {t('programs.edit')}
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ProgramEditorModal
        open={editing !== undefined}
        onClose={() => setEditing(undefined)}
        program={editing ?? null}
        status={status}
      />
    </PageContainer>
  );
}
