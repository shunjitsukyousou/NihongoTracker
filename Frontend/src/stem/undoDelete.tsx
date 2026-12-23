import { toast } from 'react-toastify';
import Button from '../components/ui/Button';
import { changeableOperation, changeOfflineOperation } from '../offline/offlineStore';
import { useUserDataStore } from '../store/userData';
import { getApiErrorMessage } from '../utils/apiError';
import { invalidateStem } from './queryKeys';

/** Offers to take back a delete that waits on the phone. */
export function showUndo(operationId: string, name: string) {
  const undo = async () => {
    const userId = useUserDataStore.getState().user?._id;
    if (!userId) return;
    try {
      await changeOfflineOperation({ id: operationId, userId }, (current) => {
        changeableOperation(current);
        return undefined;
      });
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
    const { default: queryClient } = await import('../queryClient');
    await invalidateStem(queryClient);
  };
  toast.info(
    ({ closeToast }) => (
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1 break-words">“{name}” is deleted on this phone.</span>
        <Button
          size="sm"
          onClick={() => {
            closeToast();
            void undo();
          }}
        >
          Undo
        </Button>
      </div>
    ),
    { autoClose: 10_000, closeOnClick: false },
  );
}
