import { Ellipsis } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTitleActions } from '../../hooks/useTitleActions';
import type { IMediaDocument } from '../../types';
import ActionMenu from '../ui/ActionMenu';
import { buttonClass } from '../ui/buttons';

/** The menu on the page of a title. `onRemove` is only for a title without a status. */
export default function TitleMenu({ media, onRemove }: { media: IMediaDocument; onRemove?: () => void }) {
  const navigate = useNavigate();
  const { actions, dialogs } = useTitleActions({
    title: media,
    media,
    onRemove,
    onDeleted: () => navigate('/', { replace: true }),
  });

  return (
    <>
      <ActionMenu
        label="More actions"
        actions={actions}
        trigger={{
          className: buttonClass({ appearance: 'outline', shape: 'square' }),
          label: 'More actions',
          content: <Ellipsis className="size-4" />,
        }}
      />
      {dialogs}
    </>
  );
}
