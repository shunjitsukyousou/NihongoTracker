import { useMutation } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { toast } from 'react-toastify';
import { updateHomeLayoutFn } from '../../api/trackerApi';
import { useUserDataStore } from '../../store/userData';
import type { HomeBlockId } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { defaultLayout, resolveLayout, type BlockLayout } from '../../utils/blockLayout';
import { HOME_BLOCKS } from '../../utils/homeLayout';
import Button from '../ui/Button';
import LayoutEditor from '../ui/LayoutEditor';
import Modal from '../ui/Modal';

/** Moves and hides the blocks of Home. Each change shows at once, and the server saves it for all computers. */
export default function HomeLayoutModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const saved = useUserDataStore((state) => state.user?.settings?.homeLayout);
  const show = (homeLayout?: BlockLayout<HomeBlockId>[]) => {
    const { user, setUser } = useUserDataStore.getState();
    if (user?.settings) setUser({ ...user, settings: { ...user.settings, homeLayout } });
  };
  const save = useMutation({
    mutationFn: updateHomeLayoutFn,
    // Changes come one after another, or an earlier answer could win.
    scope: { id: 'homeLayout' },
    onMutate: (next) => {
      show(next);
      return saved;
    },
    onError: (error, _, before) => {
      show(before);
      toast.error(getApiErrorMessage(error));
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit Home"
      actions={
        <>
          <Button appearance="ghost" className="mr-auto" onClick={() => save.mutate(defaultLayout(HOME_BLOCKS))}>
            <RotateCcw className="h-4 w-4" />
            Reset
          </Button>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <LayoutEditor blocks={HOME_BLOCKS} layout={resolveLayout(HOME_BLOCKS, saved)} onChange={(next) => save.mutate(next)} />
    </Modal>
  );
}
