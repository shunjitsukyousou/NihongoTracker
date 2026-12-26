import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { bringItemsBackFn, getBackupItemsFn, type WantedItems } from '../api/bringBackApi';
import { getSavedBackupsFn } from '../api/trackerApi';
import StudyScopeSwitch from '../components/StudyScopeSwitch';
import { ChangedRow, MissingRow } from '../components/bringBack/ItemRows';
import Button from '../components/ui/Button';
import DropdownSelect from '../components/ui/DropdownSelect';
import Field from '../components/ui/Field';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { usePhoneAccess } from '../hooks/usePhoneAccess';
import { useTimezone } from '../hooks/useTimezone';
import { useStudyScope } from '../store/studyScope';
import { getApiErrorMessage } from '../utils/apiError';
import { searchItems, splitItems } from '../utils/bringBack';
import { KEEP_SCROLL } from '../utils/keepScroll';
import { numberText } from '../utils/numberText';
import { backupMomentText } from '../utils/savedBackups';

/** An old backup can differ in thousands of logs. */
const SHOWN = 20;

function ItemSection<T>({ title, items, children }: { title: string; items: T[]; children: (item: T) => ReactNode }) {
  const [shown, setShown] = useState(SHOWN);
  if (!items.length) return null;
  return (
    <section className="surface p-4" aria-label={title}>
      <h2 className="font-semibold">{`${title} (${numberText(items.length)})`}</h2>
      <ul className="divide-y divide-base-content/10">{items.slice(0, shown).map(children)}</ul>
      {items.length > shown && (
        <Button size="sm" appearance="ghost" onClick={() => setShown(shown + 100)}>
          Show more
        </Button>
      )}
    </section>
  );
}

function Items({ backup }: { backup: string }) {
  const queryClient = useQueryClient();
  const scope = useStudyScope();
  const [search, setSearch] = useState('');
  const items = useQuery({
    queryKey: ['backupItems', backup],
    queryFn: () => getBackupItemsFn(backup),
    // Many screens change logs, so compare again at each visit.
    refetchOnMount: 'always',
    meta: { silentError: true },
  });
  const bring = useMutation({
    mutationFn: (wanted: WantedItems) => bringItemsBackFn(backup, wanted),
    onSuccess: () => toast.success('Brought back'),
    onError: (error) => toast.error(getApiErrorMessage(error)),
    // A log changes most totals and lists. The rows wait for the new comparison.
    onSettled: () => queryClient.invalidateQueries(),
  });
  if (items.isError)
    return <QueryError error={items.error} onRetry={() => void items.refetch()} retrying={items.isFetching} />;
  if (!items.data) return <PageLoader />;

  const { titles, logs, stem } = items.data;
  const { missing, changed } = splitItems({
    titles: scope === 'stem' ? [] : titles,
    logs: scope === 'stem' ? [] : logs,
    stem: scope === 'languages' ? [] : stem,
  });
  if (!missing.length && !changed.length)
    return <p className="surface p-6 text-center text-base-content/70">The app has all that is in this backup.</p>;
  const [foundMissing, foundChanged] = [searchItems(missing, search), searchItems(changed, search)];
  const row = { onBring: bring.mutate, isBusy: bring.isPending };
  return (
    <>
      <input
        type="search"
        className="input w-full focus:input-primary"
        placeholder="Search"
        aria-label="Search the backup"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {!foundMissing.length && !foundChanged.length && (
        <p className="surface p-6 text-center text-base-content/70">Nothing found.</p>
      )}
      <ItemSection title="Not in the app" items={foundMissing}>
        {(item) => <MissingRow key={item.key} item={item} {...row} />}
      </ItemSection>
      <ItemSection title="Changed since the backup" items={foundChanged}>
        {(item) => <ChangedRow key={item.key} item={item} {...row} />}
      </ItemSection>
    </>
  );
}

function BackupChoice() {
  const { timezone } = useTimezone();
  const [params, setParams] = useSearchParams();
  const saved = useQuery({ queryKey: ['savedBackups'], queryFn: getSavedBackupsFn, meta: { silentError: true } });
  if (saved.isError)
    return <QueryError error={saved.error} onRetry={() => void saved.refetch()} retrying={saved.isFetching} />;
  if (!saved.data) return <PageLoader />;
  if (!saved.data.length)
    return <p className="surface p-6 text-center text-base-content/70">There is no automatic backup yet.</p>;
  const wanted = params.get('backup');
  const { name } = saved.data.find((backup) => backup.name === wanted) ?? saved.data[0];
  return (
    <>
      <Field label="Backup">
        {(id) => (
          <DropdownSelect
            id={id}
            className="select w-full sm:max-w-xs"
            value={name}
            onChange={(event) => setParams({ backup: event.target.value }, KEEP_SCROLL)}
          >
            {saved.data.map((backup) => (
              <option key={backup.name} value={backup.name}>
                {backupMomentText(backup, timezone)}
              </option>
            ))}
          </DropdownSelect>
        )}
      </Field>
      <Items key={name} backup={name} />
    </>
  );
}

/** Compares a backup with the app, and brings single titles and logs back. */
export default function BringBackScreen() {
  const computer = usePhoneAccess();
  return (
    <PageContainer width="md" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl">Bring back from a backup</h1>
        <StudyScopeSwitch />
      </div>
      {computer.isError ? (
        <QueryError error={computer.error} onRetry={() => void computer.refetch()} retrying={computer.isFetching} />
      ) : computer.data === undefined ? (
        <PageLoader />
      ) : computer.data ? (
        <BackupChoice />
      ) : (
        <p className="surface p-6 text-center text-base-content/70">Open this page on the computer. A phone cannot read the backups.</p>
      )}
    </PageContainer>
  );
}
