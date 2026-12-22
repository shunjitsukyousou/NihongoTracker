import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import Button from '../../components/ui/Button';
import ResourceFormModal from './ResourceFormModal';

/** Opens the form of a new resource, and its page after the save. */
export default function NewResourceButton({ label }: { label: string }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        {label}
      </Button>
      {open && (
        <ResourceFormModal
          onClose={() => setOpen(false)}
          onSaved={(id, outline) =>
            navigate(`/stem/resources/${id}`, { state: outline ? { outline } : undefined })
          }
        />
      )}
    </>
  );
}
