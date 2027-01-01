import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppWindow, FolderOpen, FolderSearch, Save, MonitorPlay, Plus, Settings2 } from 'lucide-react';
import PageContainer from '../components/ui/PageContainer';
import Button from '../components/ui/Button';
import Spinner, { PageLoader } from '../components/ui/Spinner';
import QueryError from '../components/ui/QueryError';
import ProgramEditorModal from '../components/programs/ProgramEditorModal';
import IgnoredGames from '../components/programs/IgnoredGames';
import GameSavesModal from '../components/programs/GameSavesModal';
import DropdownSelect from '../components/ui/DropdownSelect';
import {
  CUSTOM_PROGRAM, getDiskFn, getProgramsFn, launchProgramFn, openProgramFolderFn, type IProgram,
} from '../api/programsApi';
import { hasAdultCover } from '../utils/adultCover';
import {
  DISK_FILTERS, programsOnDisk, sizeText, STATE_LABELS, type DiskFilter, type DiskOrder,
} from '../utils/gamesOnDisk';
import { useProgramStatus } from '../hooks/useProgramStatus';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { getApiErrorMessage } from '../utils/apiError';
import { getLogTypeLabel } from '../utils/logTypes';
import { titleLang } from '../utils/mediaTitle';
import { useUserDataStore } from '../store/userData';

/** All programs of this computer: titles and programs with a custom name. */
export default function ProgramsScreen() {
  const queryClient = useQueryClient();
  const { formatDateTime } = useDateFormatting();
  const status = useProgramStatus();
  const blurAdult = useUserDataStore((store) => store.user?.settings?.blurAdultContent ?? true);
  const [editing, setEditing] = useState<IProgram | null | undefined>(undefined);

  const programs = useQuery({
    queryKey: ['programs', 'list'],
    queryFn: getProgramsFn,
    enabled: Boolean(status),
  });

  const [savesOf, setSavesOf] = useState<IProgram | null>(null);
  const [filter, setFilter] = useState<DiskFilter>('all');
  const [order, setOrder] = useState<DiskOrder>('launched');
  const disk = useQuery({
    queryKey: ['programs', 'disk'],
    queryFn: getDiskFn,
    enabled: Boolean(status),
    refetchInterval: ({ state }) => (state.data?.isCounting ? 2000 : false),
  });

  const openFolder = useMutation({
    mutationFn: (program: IProgram) => openProgramFolderFn(program.type, program.mediaId),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const launch = useMutation({
    mutationFn: (program: IProgram) => launchProgramFn(program.type, program.mediaId),
    onSuccess: (program) => {
      void queryClient.invalidateQueries({ queryKey: ['programs'] });
      toast.success(`${program.media.title.contentTitleNative} started`);
      if (program.meikipopError) toast.warn(`meikipop did not start. ${program.meikipopError}`);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  if (!status) return <PageLoader />;

  const typeLabel = (program: IProgram) => {
    const key = getLogTypeLabel(program.type === CUSTOM_PROGRAM ? (program.logType ?? 'other') : program.type);
    return key ?? program.type;
  };

  const rows = programsOnDisk(programs.data ?? [], disk.data, filter, order);

  return (
    <PageContainer width="lg" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
          <MonitorPlay className="size-7 text-primary" />
          Programs
        </h1>
        <div className="flex flex-wrap gap-2">
          <Link to="/programs/find" className="btn btn-outline">
            <FolderSearch className="size-4" />
            Find my games
          </Link>
          <Button variant="primary" onClick={() => setEditing(null)}>
            <Plus className="size-4" />
            Add program
          </Button>
        </div>
      </div>

      {programs.isPending ? (
        <PageLoader />
      ) : programs.isError ? (
        <QueryError error={programs.error} onRetry={() => void programs.refetch()} />
      ) : programs.data.length === 0 ? (
        <p className="surface-muted p-6 text-center text-sm text-base-content/70">No programs yet. Add one to launch it from here and track its play time.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <DropdownSelect
              className="select select-sm w-64"
              aria-label="Show"
              value={filter}
              onChange={(event) => setFilter(event.target.value as DiskFilter)}
            >
              {DISK_FILTERS.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </DropdownSelect>
            <DropdownSelect
              className="select select-sm w-40"
              aria-label="Order"
              value={order}
              onChange={(event) => setOrder(event.target.value as DiskOrder)}
            >
              <option value="launched">Last launched</option>
              <option value="size">Largest first</option>
            </DropdownSelect>
            {disk.data && (
              <span className="ml-auto flex items-center gap-2 text-sm text-base-content/70">
                {disk.data.isCounting && <Spinner size="xs" label="Counting the space" />}
                {disk.data.totalBytes > 0 && `${sizeText(disk.data.totalBytes)} in total`}
              </span>
            )}
          </div>
          {rows.length === 0 && <p className="text-sm text-base-content/70">No program matches this filter.</p>}
          <ul className="grid gap-3 sm:grid-cols-2">
            {rows.map(({ program, item }) => {
              const isCustom = program.type === CUSTOM_PROGRAM;
              const title = program.media.title.contentTitleNative;
              return (
                <li key={program._id} className="card surface">
                  <div className="card-body flex-row items-center gap-3 p-4">
                    {program.media.contentImage ? (
                      <img
                        src={program.media.contentImage}
                        alt=""
                        className={`h-20 w-14 shrink-0 rounded-box object-cover ${blurAdult && hasAdultCover(program.media) ? 'blur-sm' : ''}`}
                      />
                    ) : (
                      <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded-box bg-base-300">
                        <AppWindow className="size-6 text-base-content/70" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      {isCustom ? (
                        <p className="truncate font-semibold" title={title} lang={titleLang(program.media)}>{title}</p>
                      ) : (
                        <Link to={`/${program.type}/${program.mediaId}`} className="link-hover block truncate font-semibold" title={title} lang={titleLang(program.media)}>
                          {title}
                        </Link>
                      )}
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="badge badge-ghost badge-sm">{typeLabel(program)}</span>
                        {isCustom && <span className="badge badge-outline badge-sm">Custom</span>}
                        {item?.isFinished && <span className="badge badge-success badge-sm">Finished</span>}
                        {item && STATE_LABELS[item.state] && (
                          <span className="badge badge-warning badge-sm">{STATE_LABELS[item.state]}</span>
                        )}
                        {typeof item?.bytes === 'number' && <span className="badge badge-ghost badge-sm">{sizeText(item.bytes)}</span>}
                        {!program.track && <span className="badge badge-ghost badge-sm">Not tracked</span>}
                      </div>
                      <p className="truncate text-xs text-base-content/70" title={program.path}>{program.processName || program.path}</p>
                      {program.launchedAt && (
                        <p className="text-xs text-base-content/70">
                          {`Last launched ${formatDateTime(program.launchedAt)}`}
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
                        Launch
                      </Button>
                      {typeof item?.bytes === 'number' && (
                        <Button size="sm" appearance="ghost" onClick={() => openFolder.mutate(program)}>
                          <FolderOpen className="size-4" />
                          Open folder
                        </Button>
                      )}
                      {(program.savesFolder || (program.savesFiles ?? []).length > 0) && (
                        <Button size="sm" appearance="ghost" onClick={() => setSavesOf(program)}>
                          <Save className="size-4" />
                          Saves
                        </Button>
                      )}
                      <Button size="sm" appearance="ghost" onClick={() => setEditing(program)}>
                        <Settings2 className="size-4" />
                        Edit program
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <IgnoredGames />

      {savesOf && <GameSavesModal program={savesOf} onClose={() => setSavesOf(null)} />}
      <ProgramEditorModal
        open={editing !== undefined}
        onClose={() => setEditing(undefined)}
        program={editing ?? null}
        status={status}
      />
    </PageContainer>
  );
}
