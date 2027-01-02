import { useState } from 'react';
import { Trash2, TriangleAlert } from 'lucide-react';
import type { IMediaDocument } from '../types';
import { titleLang } from '../utils/mediaTitle';
import { plural } from '../utils/plural';
import ModalBackdrop from './ui/ModalBackdrop';
import Spinner from './ui/Spinner';

interface RemoveFromListDialogProps {
  media: Pick<IMediaDocument, 'title' | 'originalLanguage'>;
  /** The logs of the title, and their XP. */
  logCount: number;
  xp: number;
  /** True while the page still counts the logs. */
  isCounting?: boolean;
  isRemoving: boolean;
  /** Use this when the element with the focus opens a page with Enter. */
  takesFocus?: boolean;
  onRemove: (deleteLogs: boolean) => void;
  onClose: () => void;
}

/** Asks before a title leaves the list, and if its logs go too. */
function RemoveFromListDialog({
  media,
  logCount,
  xp,
  isCounting = false,
  isRemoving,
  takesFocus = false,
  onRemove,
  onClose,
}: RemoveFromListDialogProps) {
  const [deleteLogs, setDeleteLogs] = useState(false);
  const logs = `${logCount} ${plural(logCount, 'log', 'logs')}`;

  return (
    <dialog className="modal modal-bottom sm:modal-middle modal-open">
      <div className="modal-box border border-error/20">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-full bg-error/10 text-error shrink-0">
            <Trash2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-lg">Remove from your list?</h3>
            <p className="text-sm text-base-content/70 mt-1 break-words" lang={titleLang(media)}>
              {media.title.contentTitleNative}
            </p>
          </div>
        </div>

        <div className="py-4 space-y-3">
          {isCounting ? (
            <div className="flex items-center gap-2 text-sm text-base-content/70">
              <Spinner size="xs" />
              Checking your logs for this media...
            </div>
          ) : logCount > 0 ? (
            <>
              <label className="label cursor-pointer justify-start gap-3 py-0">
                <input
                  type="checkbox"
                  className="checkbox checkbox-error checkbox-sm"
                  checked={deleteLogs}
                  onChange={(event) => setDeleteLogs(event.target.checked)}
                  disabled={isRemoving}
                />
                <span className="text-sm">Also delete my {logs} for this media</span>
              </label>

              {deleteLogs ? (
                <div role="alert" className="alert alert-warning">
                  <TriangleAlert className="h-5 w-5 shrink-0" />
                  <span className="text-sm">
                    This deletes <span className="font-semibold">{logs}</span>
                    {xp ? ` and ${Math.round(xp).toLocaleString()} XP` : ''}. Your level and streaks will be
                    recalculated. You can restore the logs from "Deleted logs" in the settings for 30 days.
                  </span>
                </div>
              ) : (
                <p className="text-sm text-base-content/70">
                  Your logs and XP are kept; the media just stops showing in your list. Logging it again brings it
                  back.
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-base-content/70">This entry has no logs, only its status will be removed.</p>
          )}
        </div>

        <div className="modal-action">
          <button type="button" autoFocus={takesFocus} className="btn btn-ghost" onClick={onClose} disabled={isRemoving}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-error gap-2"
            onClick={() => onRemove(deleteLogs)}
            disabled={isRemoving}
          >
            {isRemoving ? <Spinner size="xs" /> : <Trash2 className="w-4 h-4" />}
            Remove
          </button>
        </div>
      </div>
      <ModalBackdrop onClose={onClose} disabled={isRemoving} />
    </dialog>
  );
}

export default RemoveFromListDialog;
