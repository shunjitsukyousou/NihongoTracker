import { useState, type ReactNode } from 'react';
import { GraduationCap, Undo2 } from 'lucide-react';
import type { BackupLogVersion, BackupTitle, WantedItems } from '../../api/bringBackApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { mediaTypeConfig } from '../../constants/mediaTypeConfig';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { backupLogChanges, backupLogName } from '../../stem/backupLog';
import { minutesText } from '../../stem/labels';
import type { BackupLog } from '../../stem/types';
import type { ILog } from '../../types';
import {
  amountText,
  logChanges,
  logName,
  missingText,
  routeChanges,
  statusChanges,
  titleName,
  type ChangedItem,
  type DateText,
  type MissingItem,
} from '../../utils/bringBack';
import type { FieldChange } from '../../utils/fieldChanges';
import { logLanguage } from '../../utils/immersionLanguages';
import { textLang, titleLang } from '../../utils/mediaTitle';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import Button from '../ui/Button';
import VersionTable from './VersionTable';

interface RowProps {
  onBring: (wanted: WantedItems) => void;
  isBusy: boolean;
}

function useDateText(): DateText {
  const { formatDateOnly, formatDateTime } = useDateFormatting();
  return (date, dayOnly) => (dayOnly ? formatDateOnly(date) : formatDateTime(date));
}

function TypeIcon({ type }: { type: ILog['type'] | 'stem' }) {
  if (type === 'stem') return <GraduationCap className="h-5 w-5 shrink-0 text-accent" aria-label="STEM" />;
  const { icon: Icon, color } = mediaTypeConfig(type);
  return <Icon className={`h-5 w-5 shrink-0 ${color}`} aria-label={MEDIA_TYPE_LABELS[type]} />;
}

const logLang = (log: BackupLogVersion) => textLang(logName(log), log.media?.originalLanguage || logLanguage(log));

function useLogFacts() {
  const { formatDateOnly } = useDateFormatting();
  return {
    ofLog: (log: BackupLogVersion) => [log.unknownDate ? 'Unknown date' : formatDateOnly(log.date), amountText(log)].filter(Boolean).join(' · '),
    ofStem: ({ date, minutes, tries }: BackupLog) =>
      [formatDateOnly(date), minutes && minutesText(minutes), tries.length > 0 && `${numberText(tries.length)} ${plural(tries.length, 'try', 'tries')}`]
        .filter(Boolean)
        .join(' · '),
  };
}

function Name({ type, name, lang, detail }: { type: ILog['type'] | 'stem'; name: string; lang?: string; detail: string }) {
  return (
    <>
      <TypeIcon type={type} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words" lang={lang}>
          {name}
        </p>
        <p className="text-sm text-base-content/70">{detail}</p>
      </div>
    </>
  );
}

function BringButton({ wanted, onBring, isBusy }: RowProps & { wanted: WantedItems }) {
  return (
    <Button size="sm" appearance="outline" disabled={isBusy} onClick={() => onBring(wanted)}>
      <Undo2 className="h-4 w-4" aria-hidden="true" />
      Bring back
    </Button>
  );
}

/** The single logs of a title, for the owner who wants only some of them. */
function TitleLogs({ title, ...row }: RowProps & { title: BackupTitle }) {
  const [isOpen, setIsOpen] = useState(false);
  const facts = useLogFacts();
  const logs = title.logs.filter((log) => !log.now);
  if (!logs.length) return null;
  return (
    <div className="mt-2 pl-8">
      <Button size="sm" appearance="ghost" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? 'Hide the logs' : 'Choose single logs'}
      </Button>
      {isOpen && (
        <ul className="max-h-96 divide-y divide-base-content/10 overflow-y-auto">
          {logs.map(({ _id, backup }) => (
            <li key={_id} className="flex flex-wrap items-center gap-2 py-2">
              <p className="min-w-0 flex-1 text-sm break-words">{facts.ofLog(backup)}</p>
              <BringButton {...row} wanted={{ logs: [_id] }} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MissingRow({ item, ...row }: RowProps & { item: MissingItem }) {
  const facts = useLogFacts();
  let name: ReactNode;
  let wanted: WantedItems;
  if (item.kind === 'title') {
    const { title } = item;
    const { type, mediaId } = title;
    name = <Name type={type} name={titleName(title)} lang={titleLang(title.media)} detail={missingText(title.missing)} />;
    wanted = { titles: [{ type, mediaId }] };
  } else if (item.kind === 'log') {
    const { backup } = item.log;
    name = <Name type={backup.type} name={logName(backup)} lang={logLang(backup)} detail={facts.ofLog(backup)} />;
    wanted = { logs: [item.log._id] };
  } else {
    name = <Name type="stem" name={backupLogName(item.log.backup)} detail={facts.ofStem(item.log.backup)} />;
    wanted = { stem: [item.log._id] };
  }
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        {name}
        <BringButton {...row} wanted={wanted} />
      </div>
      {item.kind === 'title' && <TitleLogs {...row} title={item.title} />}
    </li>
  );
}

export function ChangedRow({ item, onBring, isBusy }: RowProps & { item: ChangedItem }) {
  const facts = useLogFacts();
  const dateText = useDateText();
  let name: ReactNode;
  let wanted: WantedItems;
  let changes: FieldChange[] = [];
  let language: string | undefined;
  if (item.kind === 'log') {
    const { now, backup } = item.log;
    name = <Name type={backup.type} name={logName(backup)} lang={logLang(backup)} detail={facts.ofLog(backup)} />;
    wanted = { logs: [item.log._id] };
    language = logLang(backup);
    if (now) changes = logChanges(now, backup, dateText);
  } else if (item.kind === 'stem') {
    const { now, backup } = item.log;
    name = <Name type="stem" name={backupLogName(backup)} detail={facts.ofStem(backup)} />;
    wanted = { stem: [item.log._id] };
    if (now) changes = backupLogChanges(now, backup, dateText);
  } else {
    const { title } = item;
    const { type, mediaId, media, status } = title;
    language = titleLang(media);
    name = <Name type={type} name={titleName(title)} lang={language} detail={item.kind === 'status' ? 'Status' : 'Route'} />;
    if (item.kind === 'route') {
      wanted = { routes: [item.route._id] };
      changes = routeChanges(item.route.now, item.route.backup);
    } else {
      wanted = { statuses: [{ type, mediaId }] };
      if (status) changes = statusChanges(status.now, status.backup, dateText);
    }
  }
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-3">
        {name}
        <Button size="sm" appearance="outline" disabled={isBusy} onClick={() => onBring(wanted)}>
          Use the backup
        </Button>
      </div>
      <VersionTable changes={changes} language={language} />
    </li>
  );
}
