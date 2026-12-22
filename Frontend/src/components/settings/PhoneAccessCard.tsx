import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Smartphone, Trash2 } from 'lucide-react';
import {
  createPhoneCodeFn,
  getPhoneAccessFn,
  removePhoneFn,
  setPhoneAccessFn,
  type IPhoneAccess,
  type IPhoneCode,
} from '../../api/phoneApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { isNativeApp } from '../../utils/nativeRuntime';
import Button from '../ui/Button';

const QUERY_KEY = ['phoneAccess'];

/** Lets the Android app use the server of this computer. */
export default function PhoneAccessCard() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState<IPhoneCode | null>(null);
  const { data: access } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: getPhoneAccessFn,
    enabled: !isNativeApp(),
    // The new phone appears in the list while the user looks at the code.
    refetchInterval: (query) => (code ? 2000 : query.state.data?.problem ? 10_000 : false),
  });

  const phoneCount = access?.phones.length ?? 0;
  // A code connects one phone, so hide it after a change of the list.
  useEffect(() => setCode(null), [phoneCount]);
  useEffect(() => {
    if (!code) return undefined;
    const left = new Date(code.expiresAt).getTime() - Date.now();
    const timer = setTimeout(() => setCode(null), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [code]);

  const save = (next: IPhoneAccess) => queryClient.setQueryData(QUERY_KEY, next);
  const onError = (error: unknown) => {
    toast.error(getApiErrorMessage(error));
  };
  const toggle = useMutation({
    mutationFn: setPhoneAccessFn,
    onSuccess: (next) => {
      setCode(null);
      save(next);
    },
    onError,
  });
  const create = useMutation({
    mutationFn: createPhoneCodeFn,
    onSuccess: setCode,
    onError,
  });
  const remove = useMutation({ mutationFn: removePhoneFn, onSuccess: save, onError });

  const confirmRemove = async (id: string, name: string) => {
    const confirmed = await confirmDialog(`${name} needs a new code to connect again.`, {
      title: 'Remove phone',
      confirmLabel: 'Remove phone',
      destructive: true,
    });
    if (confirmed) remove.mutate(id);
  };

  if (!access) return null;
  const [address, ...others] = access.addresses;

  return (
    <div className="card surface">
      <div className="card-body gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="card-title">
            <Smartphone className="size-5 text-primary" />
            Android app
          </h2>
          <input
            type="checkbox"
            className="toggle toggle-primary"
            aria-label="Let phones connect"
            checked={access.enabled}
            disabled={toggle.isPending}
            onChange={(event) => toggle.mutate(event.target.checked)}
          />
        </div>
        <p className="text-sm text-base-content/70">Use NihongoTracker on your phone while both devices are on the same network. Logs that you add elsewhere wait on the phone.</p>
        {access.problem && (
          <div role="alert" className="alert alert-error alert-soft text-sm">
            {`${access.problem}. Phones cannot connect until this port is free. The app tries again by itself.`}
          </div>
        )}
        {access.enabled && !access.problem && (
          <>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="surface-muted p-4">
                <dt className="text-sm text-base-content/70">Address</dt>
                <dd className="select-all break-all font-mono text-xl font-semibold">
                  {address ?? 'No network found'}
                </dd>
                {others.length > 0 && (
                  <dd className="mt-1 break-all text-xs text-base-content/70">
                    {`If it does not answer, try: ${others.join(', ')}`}
                  </dd>
                )}
              </div>
              <div className="surface-muted p-4">
                <dt className="text-sm text-base-content/70">Code</dt>
                <dd>
                  {code ? (
                    <span className="select-all font-mono text-xl font-semibold tracking-widest">
                      {code.code}
                    </span>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      className="mt-1"
                      loading={create.isPending}
                      onClick={() => create.mutate()}
                    >
                      Show code
                    </Button>
                  )}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-base-content/70">If Windows asks, allow access on private networks. The connection is not encrypted, so use it only on a network that you trust.</p>
          </>
        )}
        {access.phones.length > 0 && (
          <ul className="space-y-2">
            {access.phones.map((phone) => (
              <li key={phone._id} className="surface-muted flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{phone.name}</p>
                  <p className="text-xs text-base-content/70">
                    {`Last used ${new Date(phone.lastUsedAt).toLocaleDateString()}`}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-square"
                  aria-label="Remove phone"
                  disabled={remove.isPending}
                  onClick={() => void confirmRemove(phone._id, phone.name)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
