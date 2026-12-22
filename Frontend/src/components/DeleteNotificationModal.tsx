import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Trash2 } from 'lucide-react';
import type { INotificationListItem } from '../types';
import { getNotificationLabel } from '../utils/notificationText';
import Button from './ui/Button';
import Modal from './ui/Modal';

interface DeleteNotificationModalProps {
  item: INotificationListItem;
  onClose: () => void;
  onConfirm: (skipNextTime: boolean) => void;
}

export default function DeleteNotificationModal({ item, onClose, onConfirm }: DeleteNotificationModalProps) {
  const [skipNextTime, setSkipNextTime] = useState(false);

  // The header that contains the bell is a stacking context and would trap the modal.
  return createPortal(
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={
        <span className="flex items-center gap-3">
          <Trash2 className="h-5 w-5 text-error" />
          Delete notification?
        </span>
      }
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="error" onClick={() => onConfirm(skipNextTime)}>
            <Check className="h-4 w-4" />
            Delete
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-base-content/80">{getNotificationLabel(item)}</p>
      <label className="label cursor-pointer justify-start gap-3 py-2 text-base-content">
        <input
          type="checkbox"
          className="checkbox checkbox-primary checkbox-sm"
          checked={skipNextTime}
          onChange={(event) => setSkipNextTime(event.target.checked)}
        />
        Don't show again
      </label>
    </Modal>,
    document.body
  );
}
