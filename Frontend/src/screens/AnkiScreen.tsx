import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { NotebookPen, Plus, SkipForward, SquareStack, Trash2 } from 'lucide-react';
import PageContainer from '../components/ui/PageContainer';
import Button from '../components/ui/Button';
import Field from '../components/ui/Field';
import DropdownSelect from '../components/ui/DropdownSelect';
import { PageLoader } from '../components/ui/Spinner';
import QueryError from '../components/ui/QueryError';
import QuickLog from '../components/QuickLog';
import {
  attachAnkiDeckFn,
  detachAnkiDeckFn,
  getAnkiOverviewFn,
  updateAnkiDeckFn,
  type IAnkiDeck,
  type IAnkiPending,
} from '../api/ankiApi';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import { useTimezone } from '../hooks/useTimezone';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import { languageName } from '../utils/immersionLanguages';
import { plural } from '../utils/plural';

const QUERY_KEY = ['anki'];

function minutesOf(milliseconds: number) {
  return milliseconds > 0 ? Math.max(1, Math.round(milliseconds / 60_000)) : 0;
}

function duration(milliseconds: number) {
  const minutes = minutesOf(milliseconds);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

/** The start of the current day of the user, with the day start hour. */
function startOfDay(dayStartHour: number) {
  const now = new Date();
  const start = new Date(now);
  start.setHours(dayStartHour, 0, 0, 0);
  if (start > now) start.setDate(start.getDate() - 1);
  return start.getTime();
}

/** The deck and the reviews that a log covers. The reviews stay fixed while the form is open. */
interface LogTarget {
  deck: IAnkiDeck;
  pending: IAnkiPending | null;
}

export default function AnkiScreen() {
  const queryClient = useQueryClient();
  const languages = useImmersionLanguages();
  const { dayStartHour } = useTimezone();
  const [deckName, setDeckName] = useState('');
  const [language, setLanguage] = useState('');
  const [countToday, setCountToday] = useState(true);
  const [logging, setLogging] = useState<LogTarget | null>(null);

  const overview = useQuery({
    queryKey: QUERY_KEY,
    queryFn: getAnkiOverviewFn,
    refetchInterval: 60_000,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });
  const onError = (error: unknown) => toast.error(getApiErrorMessage(error));

  const attach = useMutation({
    mutationFn: attachAnkiDeckFn,
    onSuccess: () => {
      setDeckName('');
      void refresh();
    },
    onError,
  });

  const update = useMutation({
    mutationFn: ({ id, ...changes }: { id: string; language?: string; loggedUntil?: number }) =>
      updateAnkiDeckFn(id, changes),
    onSettled: refresh,
    onError,
  });

  const detach = useMutation({
    mutationFn: detachAnkiDeckFn,
    onSettled: refresh,
    onError,
  });

  if (overview.isPending) return <PageLoader />;
  if (overview.isError) {
    return (
      <PageContainer width="lg">
        <QueryError error={overview.error} onRetry={() => void overview.refetch()} />
      </PageContainer>
    );
  }

  const { connected, ankiDecks, decks } = overview.data;
  const attachedNames = new Set(decks.map((deck) => deck.name));
  const freeDecks = ankiDecks.filter((name) => !attachedNames.has(name));
  const selectedDeck = freeDecks.includes(deckName) ? deckName : (freeDecks[0] ?? '');
  const selectedLanguage = language || languages[0];
  const languageChoices = (current: string) => (languages.includes(current) ? languages : [...languages, current]);
  const groups = [...new Set([...languages, ...decks.map((deck) => deck.language)])]
    .map((code) => ({ code, decks: decks.filter((deck) => deck.language === code) }))
    .filter((group) => group.decks.length > 0);

  const submitAttach = () => {
    if (!selectedDeck) return;
    attach.mutate({
      name: selectedDeck,
      language: selectedLanguage,
      since: countToday ? startOfDay(dayStartHour) : undefined,
    });
  };

  const loggedMinutes = minutesOf(logging?.pending?.time ?? 0);

  const confirmSkip = async (deck: IAnkiDeck, pending: IAnkiPending) => {
    const message = `Skip ${duration(pending.time)} of ${deck.name} without a log?`;
    if (await confirmDialog(message, { destructive: true, confirmLabel: 'Skip' })) {
      update.mutate({ id: deck._id, loggedUntil: pending.until });
    }
  };

  const confirmDetach = async (deck: IAnkiDeck) => {
    if (await confirmDialog(`Remove ${deck.name}? Its logs stay.`, { destructive: true, confirmLabel: 'Remove deck' })) {
      detach.mutate(deck._id);
    }
  };

  return (
    <PageContainer width="lg" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
          <SquareStack className="size-7 text-primary" />
          Anki
        </h1>
        <span className={connected ? 'badge badge-success' : 'badge badge-warning'}>
          {connected ? 'Connected' : 'Not connected'}
        </span>
      </div>

      {!connected && (
        <div role="alert" className="alert alert-warning">
          <span>Anki did not answer. Open Anki on this computer with the AnkiConnect add-on (code 2055492159).</span>
        </div>
      )}

      {connected && (
        <section className="card surface">
          <div className="card-body gap-3">
            <h2 className="card-title text-base">Attach a deck</h2>
            {freeDecks.length === 0 ? (
              <p className="text-sm text-base-content/70">All decks of Anki are attached.</p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Deck">
                    <DropdownSelect
                      className="select w-full"
                      value={selectedDeck}
                      onChange={(event) => setDeckName(event.target.value)}
                    >
                      {freeDecks.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </DropdownSelect>
                  </Field>
                  <Field label="Language">
                    <DropdownSelect
                      className="select w-full"
                      value={selectedLanguage}
                      onChange={(event) => setLanguage(event.target.value)}
                    >
                      {languages.map((code) => (
                        <option key={code} value={code}>
                          {languageName(code)}
                        </option>
                      ))}
                    </DropdownSelect>
                  </Field>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-primary checkbox-sm"
                      checked={countToday}
                      onChange={(event) => setCountToday(event.target.checked)}
                    />
                    Count today's reviews
                  </label>
                  <Button variant="primary" loading={attach.isPending} onClick={submitAttach}>
                    <Plus className="size-4" />
                    Attach deck
                  </Button>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {decks.length === 0 ? (
        <p className="surface-muted p-6 text-center text-sm text-base-content/70">No decks attached yet.</p>
      ) : (
        groups.map((group) => (
          <section key={group.code} className="space-y-3">
            <h2 className="text-lg font-semibold">{languageName(group.code)}</h2>
            <ul className="space-y-2">
              {group.decks.map((deck) => {
                const pending = deck.pending;
                const hasTime = Boolean(pending && pending.time > 0);
                return (
                  <li key={deck._id} className="card surface">
                    <div className="card-body flex-row flex-wrap items-center gap-3 p-4">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate font-semibold" title={deck.name}>
                          {deck.name}
                        </p>
                        <p className="text-sm text-base-content/70">
                          {deck.found === false
                            ? 'Anki has no deck with this name'
                            : !pending
                              ? 'Open Anki to see the time to log'
                              : hasTime
                                ? `${pending.reviews} ${plural(pending.reviews, 'review,', 'reviews,')} ${duration(pending.time)} to log`
                                : 'No new reviews'}
                        </p>
                      </div>
                      <DropdownSelect
                        className="select select-sm w-36"
                        aria-label="Language"
                        value={deck.language}
                        disabled={update.isPending}
                        onChange={(event) => update.mutate({ id: deck._id, language: event.target.value })}
                      >
                        {languageChoices(deck.language).map((code) => (
                          <option key={code} value={code}>
                            {languageName(code)}
                          </option>
                        ))}
                      </DropdownSelect>
                      <Button size="sm" variant="primary" onClick={() => setLogging({ deck, pending })}>
                        <NotebookPen className="size-4" />
                        Log
                      </Button>
                      {pending && hasTime && (
                        <Button
                          size="sm"
                          appearance="ghost"
                          shape="square"
                          aria-label="Skip"
                          title="Skip"
                          disabled={update.isPending}
                          onClick={() => void confirmSkip(deck, pending)}
                        >
                          <SkipForward className="size-4" />
                        </Button>
                      )}
                      <Button
                        size="sm"
                        appearance="ghost"
                        shape="square"
                        aria-label="Remove deck"
                        title="Remove deck"
                        disabled={detach.isPending}
                        onClick={() => void confirmDetach(deck)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {logging && (
        <QuickLog
          key={logging.deck._id}
          open
          allowedTypes={['anki']}
          initialValues={{
            type: 'anki',
            description: logging.deck.name,
            language: logging.deck.language,
            hours: Math.floor(loggedMinutes / 60),
            minutes: loggedMinutes % 60,
          }}
          onClose={() => setLogging(null)}
          onLogged={async () => {
            const target = logging;
            if (target.pending && target.pending.until > target.deck.loggedUntil) {
              await updateAnkiDeckFn(target.deck._id, { loggedUntil: target.pending.until }).catch(onError);
            }
            await refresh();
          }}
        />
      )}
    </PageContainer>
  );
}
