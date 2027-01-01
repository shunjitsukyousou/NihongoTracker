import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { toast } from 'react-toastify';
import { deleteReplacedTextFn, getReplacedTextsFn, restoreReplacedTextFn, type IReplacedText } from '../../api/notesApi';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { stemKeys } from '../../stem/queryKeys';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { textLang } from '../../utils/mediaTitle';
import type { Notebook } from '../../utils/notebooks';
import Button from '../ui/Button';
import NoteText from './NoteText';

interface ReplacedTextsProps {
  notebook: Notebook;
  /** Shows only the texts of this page or topic. */
  target?: string;
  language?: string | null;
  onRestored?: (text: IReplacedText) => void;
}

/** The older texts of notes that two computers changed before a sync. Without one, nothing shows. */
export default function ReplacedTexts({ notebook, target, language, onRestored }: ReplacedTextsProps) {
  const queryClient = useQueryClient();
  const { formatDateTime } = useDateFormatting();
  const { data = [] } = useQuery({
    queryKey: ['notes', 'copies', notebook],
    queryFn: () => getReplacedTextsFn(notebook),
    meta: { silentError: true },
  });
  const refresh = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: ['notes'] }), queryClient.invalidateQueries({ queryKey: stemKeys.notes })]);
  const restore = useMutation({
    mutationFn: (item: IReplacedText) => restoreReplacedTextFn(item._id),
    onSuccess: async (_, item) => {
      await refresh();
      onRestored?.(item);
      toast.success('The text is back');
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: deleteReplacedTextFn,
    onSuccess: refresh,
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const confirmRemove = async (item: IReplacedText) => {
    if (await confirmDialog('Delete this older text?', { destructive: true, confirmLabel: 'Delete' })) remove.mutate(item._id);
  };
  const shown = data.filter((item) => !target || item.targetId === target);
  if (!shown.length) return null;
  const isBusy = restore.isPending || remove.isPending;
  return (
    <section className="surface space-y-3 border-warning/50 p-4 sm:p-6" aria-labelledby="replaced-texts">
      <div className="space-y-1">
        <h2 id="replaced-texts" className="flex items-center gap-2 text-lg font-semibold">
          <History className="h-5 w-5 text-warning" aria-hidden="true" />
          Replaced texts
        </h2>
        <p className="text-sm text-base-content/70">A newer text replaced these. When you bring one back, the text of now comes here.</p>
      </div>
      <ul className="space-y-3">
        {shown.map((item) => (
          <li key={item._id} className="surface-muted space-y-2 p-3">
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              {!target && (
                <span className="font-semibold wrap-anywhere" lang={item.name ? textLang(item.name, language) : undefined}>
                  {item.name ?? (item.source === 'draft' ? 'Note for the next log' : 'A topic that is gone')}
                </span>
              )}
              <span className="text-xs text-base-content/70">
                {`Written ${formatDateTime(item.writtenAt)}${item.source === 'page' && item.isGone ? ' · Deleted page' : ''}`}
              </span>
            </div>
            <NoteText text={item.text} isStem={notebook.type === 'stem'} />
            <div className="flex flex-wrap gap-2">
              {!(item.source === 'topic' && item.isGone) && (
                <Button size="sm" disabled={isBusy} onClick={() => restore.mutate(item)}>Bring back</Button>
              )}
              <Button size="sm" appearance="ghost" disabled={isBusy} onClick={() => void confirmRemove(item)}>Delete</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
