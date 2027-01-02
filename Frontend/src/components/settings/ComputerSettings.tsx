import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Network, RotateCw } from 'lucide-react';
import { toast } from 'react-toastify';
import {
  restartAppFn,
  saveComputerSettingsFn,
  testKeyFn,
  type ComputerSettings as Settings,
  type KeyService,
  type SettingChanges,
} from '../../api/settingsFileApi';
import { COMPUTER_SETTINGS_KEY } from '../../hooks/useComputerSettings';
import { getApiErrorMessage } from '../../utils/apiError';
import { keyTestText } from '../../utils/keyTest';
import Button from '../ui/Button';
import Field from '../ui/Field';
import BrowserLinksCard from './BrowserLinksCard';
import DataFolderCard from './DataFolderCard';
import MeikipopCard from './MeikipopCard';
import ScreenshotKeyCard from './ScreenshotKeyCard';
import SmallWindowCard from './SmallWindowCard';

interface Service {
  id: KeyService;
  title: string;
  /** What the key adds. */
  text: string;
  /** The page where the owner gets the key. */
  link?: string;
  fields: { name: string; label: string }[];
}

const SERVICES: Service[] = [
  {
    id: 'igdb',
    title: 'IGDB',
    text: 'More results in the search for games.',
    link: 'https://api-docs.igdb.com/#account-creation',
    fields: [
      { name: 'IGDB_CLIENT_ID', label: 'Client ID' },
      { name: 'IGDB_CLIENT_SECRET', label: 'Client secret' },
    ],
  },
  {
    id: 'googleBooks',
    title: 'Google Books',
    text: 'More results in the search for books. Without a key, the search uses Open Library.',
    link: 'https://console.cloud.google.com/apis/library/books.googleapis.com',
    fields: [{ name: 'GOOGLE_BOOKS_API_KEY', label: 'API key' }],
  },
  {
    id: 'youtube',
    title: 'YouTube',
    text: 'YouTube links work without a key. The app uses it only when YouTube does not answer.',
    link: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com',
    fields: [{ name: 'YOUTUBE_API_KEY', label: 'API key' }],
  },
  {
    id: 'anki',
    title: 'AnkiConnect',
    text: 'Only when the settings of the AnkiConnect add-on have a key or another address.',
    fields: [
      { name: 'ANKICONNECT_KEY', label: 'API key' },
      { name: 'ANKICONNECT_URL', label: 'Address' },
    ],
  },
];

const OTHERS = [
  { name: 'PHONE_PORT', label: 'Port for phones', hint: 'Phones that are connected now need the new address and a new code.' },
  { name: 'JITEN_API_URL', label: 'Address of Jiten' },
  { name: 'GITHUB_API_URL', label: 'Address of GitHub for the sync' },
];

const TITLES = 'MEDIA_CACHE_ENABLED';

/** The settings of this computer, which `settings.txt` keeps. The app reads them only at its start. */
export default function ComputerSettings({ settings, onEdit }: {
  settings: Settings;
  /** Tells the page if there are texts that are not saved. */
  onEdit: (edited: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState<SettingChanges>({});
  const [failure, setFailure] = useState<{ name?: string; text: string } | null>(null);
  const isEdited = Object.keys(typed).length > 0;
  useEffect(() => {
    onEdit(isEdited);
    return () => onEdit(false);
  }, [isEdited, onEdit]);

  const keep = (next: Settings) => queryClient.setQueryData(COMPUTER_SETTINGS_KEY, next);
  const save = useMutation({
    mutationFn: saveComputerSettingsFn,
    onSuccess: (next) => {
      keep(next);
      setTyped({});
      setFailure(null);
      toast.success('Saved');
    },
    onError: (error) => setFailure({ name: failedName(error), text: getApiErrorMessage(error) }),
  });
  const restart = useMutation({
    mutationFn: restartAppFn,
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const settingOf = (name: string) => settings.settings.find((setting) => setting.name === name)!;
  const change = (name: string, value: string | null) => {
    setFailure(null);
    setTyped((current) => {
      const others = { ...current };
      delete others[name];
      const saved = settingOf(name);
      // The text is again as it was, so nothing changed. The page does not know the text of a key.
      const isSame = value === (saved.value ?? '') || (value === null && !saved.isSet);
      return isSame ? others : { ...others, [name]: value };
    });
  };
  const field = (name: string, label: string, hint?: ReactNode) => {
    const setting = settingOf(name);
    // A key and a setting with a normal value show in different ways.
    const isKey = !setting.default;
    const isRemoved = typed[name] === null;
    const shown = typed[name] ?? (isRemoved ? '' : (setting.value ?? ''));
    const error = failure?.name === name ? failure.text : undefined;
    return (
      <Field key={name} label={label} hint={setting.isFixed ? 'The environment of this computer sets it.' : hint} error={error}>
        {(id) => (
          <div className="flex gap-2">
            <input
              id={id}
              className="input w-full focus:input-primary"
              autoComplete="off"
              spellCheck={false}
              disabled={setting.isFixed}
              placeholder={isKey ? (setting.isSet && !isRemoved ? 'Saved' : '') : setting.default}
              value={shown}
              onChange={(event) => change(name, event.target.value)}
            />
            {setting.isSet && !setting.isFixed && !isRemoved && (
              <Button appearance="ghost" aria-label={`Remove ${label}`} onClick={() => change(name, null)}>
                Remove
              </Button>
            )}
          </div>
        )}
      </Field>
    );
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isEdited) save.mutate(typed);
    else toast.info('Nothing changed');
  };
  const titles = settingOf(TITLES);

  return (
    <div className="space-y-6">
      {settings.needsRestart && (
        <div role="status" className="alert alert-info sticky top-[calc(var(--site-header-offset)+1rem)] z-10 follow-site-header">
          <span className="flex-1">Restart the app to use the changes.</span>
          {settings.canRestart && (
            <Button size="sm" loading={restart.isPending || restart.isSuccess} onClick={() => restart.mutate()}>
              <RotateCw className="h-4 w-4" />
              Restart now
            </Button>
          )}
        </div>
      )}
      <form noValidate className="space-y-6" onSubmit={submit}>
        <section className="card surface" aria-labelledby="service-keys">
          <div className="card-body gap-6">
            <div>
              <h2 id="service-keys" className="card-title">
                <KeyRound className="size-5 text-primary" />
                Keys
              </h2>
              <p className="text-sm text-base-content/70">They stay in a file on this computer, out of the sync and the backups.</p>
            </div>
            {SERVICES.map((service) => (
              <section key={service.id} aria-label={service.title}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h3 className="font-semibold">{service.title}</h3>
                  {service.link && (
                    <a className="link text-sm" href={service.link} target="_blank" rel="noreferrer">
                      Get a key
                    </a>
                  )}
                </div>
                <p className="text-sm text-base-content/70">{service.text}</p>
                <div className="grid gap-x-4 sm:grid-cols-2">
                  {service.fields.map(({ name, label }) => field(name, label))}
                </div>
                <KeyTestRow service={service} typed={typed} />
              </section>
            ))}
          </div>
        </section>
        <section className="card surface" aria-labelledby="connections">
          <div className="card-body gap-4">
            <h2 id="connections" className="card-title">
              <Network className="size-5 text-primary" />
              Connections
            </h2>
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <span>
                <span className="font-medium">Download popular titles</span>
                <span className="block text-sm text-base-content/70">Without them, Browse shows only the titles that you logged.</span>
              </span>
              <input
                type="checkbox"
                className="toggle toggle-primary"
                disabled={titles.isFixed}
                checked={(typed[TITLES] ?? titles.value ?? titles.default) !== 'false'}
                onChange={(event) => change(TITLES, event.target.checked ? null : 'false')}
              />
            </label>
            {OTHERS.map(({ name, label, hint }) => field(name, label, hint))}
          </div>
        </section>
        {failure && !failure.name && (
          <p role="alert" className="text-sm text-error">
            {failure.text}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" block loading={save.isPending}>
          Save
        </Button>
      </form>
      <BrowserLinksCard />
      <MeikipopCard />
      <SmallWindowCard />
      <ScreenshotKeyCard />
      <DataFolderCard folder={settings.dataFolder} onSaved={keep} />
    </div>
  );
}

/** Tests the typed key, or the saved one. The result goes away when the owner types again. */
function KeyTestRow({ service, typed }: { service: Service; typed: SettingChanges }) {
  const values = Object.fromEntries(service.fields.filter(({ name }) => name in typed).map(({ name }) => [name, typed[name]]));
  const tested = JSON.stringify(values);
  const test = useMutation({ mutationFn: testKeyFn });
  const isCurrent = test.variables && JSON.stringify(test.variables.values) === tested;
  const problem = test.error && getApiErrorMessage(test.error);
  return (
    <div className="mt-2 flex min-h-8 flex-wrap items-center gap-3">
      <Button size="sm" aria-label={`Test ${service.title}`} loading={test.isPending} onClick={() => test.mutate({ service: service.id, values })}>
        Test
      </Button>
      {isCurrent && (test.data || problem) && (
        <p role="status" className={`text-sm ${test.data?.state === 'ok' ? 'text-success' : 'text-error'}`}>
          {test.data ? keyTestText(service.id, test.data) : problem}
        </p>
      )}
    </div>
  );
}

/** The setting that the server did not accept. */
function failedName(error: unknown): string | undefined {
  const body = (error as { response?: { data?: { params?: { name?: string } } } }).response?.data;
  return body?.params?.name;
}
