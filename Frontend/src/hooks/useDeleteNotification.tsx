import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteNotificationFn } from '../api/notificationsApi';
import DeleteNotificationModal from '../components/DeleteNotificationModal';
import type { INotificationListItem } from '../types';

const SKIP_CONFIRM_KEY = 'notificationsDeleteConfirmDisabled';

function skipsConfirm() {
  try {
    return localStorage.getItem(SKIP_CONFIRM_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Deletes a notification after a confirmation, which the user can turn off. Render `modal`. */
export function useDeleteNotification() {
  const queryClient = useQueryClient();
  const [item, setItem] = useState<INotificationListItem | null>(null);
  const { mutate } = useMutation({
    mutationFn: deleteNotificationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.refetchQueries({ queryKey: ['notifications', 'summary'] }),
        queryClient.refetchQueries({ queryKey: ['notifications', 'list'] }),
      ]),
  });

  const requestDelete = (next: INotificationListItem) => {
    if (skipsConfirm()) mutate(next.id);
    else setItem(next);
  };

  const modal = item && (
    <DeleteNotificationModal
      item={item}
      onClose={() => setItem(null)}
      onConfirm={(skipNextTime) => {
        if (skipNextTime) {
          try {
            localStorage.setItem(SKIP_CONFIRM_KEY, 'true');
          } catch {
            // The confirmation shows again next time.
          }
        }
        mutate(item.id);
        setItem(null);
      }}
    />
  );

  return { requestDelete, modal };
}
