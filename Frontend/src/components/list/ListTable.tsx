import { ArrowDown, ArrowUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { IMediaDocument } from '../../types';
import { MEDIA_STATUS_LABELS, MEDIA_TYPE_LABELS } from '../../constants/labels';
import { MEDIA_TYPE_CLASSES } from '../../constants/mediaColors';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { getMediaStatus, mediaSelectionKey } from '../../utils/immersionList';
import { LIST_COLUMNS, nextListSort, shownColumns, type ListColumn, type ListSort } from '../../utils/listTable';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { statusText } from '../../utils/repeats';

/** A narrow window shows the first columns that fit, and always the sorted one. */
const WIDTH_CLASSES: Record<ListColumn, string> = {
  title: '',
  hours: '',
  last: 'hidden sm:table-cell',
  status: 'hidden md:table-cell',
  score: 'hidden md:table-cell',
  characters: 'hidden md:table-cell',
  speed: 'hidden lg:table-cell',
  type: 'hidden lg:table-cell',
  known: 'hidden lg:table-cell',
  first: 'hidden xl:table-cell',
};

const NUMBERS: ListColumn[] = ['score', 'speed', 'hours', 'characters', 'known'];

interface ListTableProps {
  media: IMediaDocument[];
  sort: ListSort;
  onSort: (sort: ListSort) => void;
  selectionMode: boolean;
  selectedKeys: ReadonlyMap<string, unknown>;
  onToggleSelection: (media: IMediaDocument) => void;
  batchBusy: boolean;
}

export default function ListTable({
  media,
  sort,
  onSort,
  selectionMode,
  selectedKeys,
  onToggleSelection,
  batchBusy,
}: ListTableProps) {
  const { formatNumber, formatDateOnly } = useDateFormatting();
  const columns = shownColumns(media, sort.column);
  const classOf = (column: ListColumn) =>
    `${column === sort.column ? '' : WIDTH_CLASSES[column]} ${NUMBERS.includes(column) ? 'text-right tabular-nums' : ''}`;

  const cell = (item: IMediaDocument, column: ListColumn) => {
    const value = LIST_COLUMNS[column].value(item);
    if (value === null) return null;
    switch (column) {
      case 'title':
        return (
          <Link
            to={`/${encodeURIComponent(item.type)}/${encodeURIComponent(item.contentId)}`}
            className="link-hover line-clamp-2 break-words font-medium"
            lang={titleLang(item)}
          >
            {getMediaDisplayTitle(item)}
          </Link>
        );
      case 'type':
        return <span className={MEDIA_TYPE_CLASSES[item.type].color}>{MEDIA_TYPE_LABELS[item.type]}</span>;
      case 'status':
        return statusText(item, MEDIA_STATUS_LABELS[getMediaStatus(item)]);
      case 'hours':
        return formatNumber(Number(value) / 60, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      case 'score':
      case 'speed':
      case 'characters':
        return formatNumber(Number(value), { maximumFractionDigits: 0 });
      case 'known':
        return `${value}%`;
      case 'first':
        return formatDateOnly(item.firstLogDate!);
      case 'last':
        return formatDateOnly(item.lastLogDate!);
    }
  };

  const Arrow = sort.descending ? ArrowDown : ArrowUp;
  return (
    <div className="surface overflow-x-auto">
      <table className="table table-sm" aria-label="All titles">
        <thead>
          <tr>
            {selectionMode && <th className="w-8" />}
            {columns.map((column) => (
              <th
                key={column}
                className={classOf(column)}
                aria-sort={column !== sort.column ? undefined : sort.descending ? 'descending' : 'ascending'}
              >
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1 hover:text-base-content"
                  onClick={() => onSort(nextListSort(sort, column))}
                >
                  {LIST_COLUMNS[column].label}
                  {column === sort.column && <Arrow aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {media.map((item) => {
            const key = mediaSelectionKey(item);
            return (
              <tr key={key} className={selectionMode && selectedKeys.has(key) ? 'bg-primary/10' : 'hover:bg-base-200/60'}>
                {selectionMode && (
                  <td>
                    <input
                      type="checkbox"
                      className="checkbox checkbox-primary checkbox-sm"
                      checked={selectedKeys.has(key)}
                      disabled={batchBusy}
                      onChange={() => onToggleSelection(item)}
                      aria-label={`Select ${getMediaDisplayTitle(item)}`}
                    />
                  </td>
                )}
                {columns.map((column) => (
                  <td key={column} className={classOf(column)}>
                    {cell(item, column)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
