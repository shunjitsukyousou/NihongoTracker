import { createElement } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useLogCelebrationStore } from '../store/logCelebration';
import type { ILog } from '../types';

/** The types whose logs have no title on purpose. `status::LISTED` in the server has all others. */
const NO_TITLE: ILog['type'][] = ['audio', 'anki', 'quiz', 'other', 'reading'];

export const hasNoTitleYet = (log: Pick<ILog, 'type' | 'mediaId'>) => !log.mediaId && !NO_TITLE.includes(log.type);

/** After the save of a log with only a name, shows the way to its title. */
export function offerTitle(log: Pick<ILog, 'type' | 'mediaId'>) {
  if (!hasNoTitleYet(log)) return;
  // The celebration covers the page that the link opens.
  const onClick = () => useLogCelebrationStore.getState().close();
  const link = createElement(Link, { to: '/log-check?tab=titles', className: 'link', onClick }, 'Find the title');
  toast.info(createElement('span', null, 'Saved without a title. ', link), { toastId: 'untitled-log', autoClose: 8000 });
}
