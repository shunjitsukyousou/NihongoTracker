import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Smartphone, Trash2 } from 'lucide-react';
import {
  createPhoneCodeFn,
  leavePhoneFn,
  removePhoneFn,
  setPhoneAccessFn,
  type IPhoneAccess,
  type IPhoneCode,
} from '../../api/phoneApi';
import { PHONE_ACCESS_KEY, usePhoneAccess } from '../../hooks/usePhoneAccess';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { pairingAddress } from '../../utils/pairingCode';
import Button from '../ui/Button';
import DropdownSelect from '../ui/DropdownSelect';
import QrCode from '../ui/QrCode';

/** Lets the browser of a phone open the app of this computer. There, it only disconnects the phone. */
export default function PhoneAccessCard() {
  const { formatDateOnly } = useDateFormatting();
  const queryClient = useQueryClient();
  const [code, setCode] = useState<(IPhoneCode & { shownAt: number; phones: number }) | null>(null);
  // The address in the picture, when the owner chose another one.
  const [chosen, setChosen] = useState<string | null>(null);
  // The new phone appears in the list while the user looks at the code.
  const { data: access, dataUpdatedAt } = usePhoneAccess(Boolean(code));

  const phoneCount = access?.phones.length ?? 0;
  // A code connects one phone, so hide it after a change of the list.
  useEffect(() => setCode(null), [phoneCount]);
  // Some wrong tries end the code early. The answers from before the code do not know it yet.
  const isEnded = Boolean(code && access && !access.hasCode && dataUpdatedAt > code.shownAt && phoneCount === code.phones);
  useEffect(() => {
    if (!isEnded) return;
    setCode(null);
    toast.info('The code ended. Show a new one.');
  }, [isEnded]);
  useEffect(() => {
    if (!code) return undefined;
    const left = new Date(code.expiresAt).getTime() - Date.now();
    const timer = setTimeout(() => setCode(null), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [code]);

  const save = (next: IPhoneAccess) => queryClient.setQueryData(PHONE_ACCESS_KEY, next);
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
    onSuccess: async (next) => {
      // An answer from before the code must not end it.
      await queryClient.cancelQueries({ queryKey: PHONE_ACCESS_KEY });
      setCode({ ...next, shownAt: Date.now(), phones: phoneCount });
    },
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

  if (access === null) return <ThisPhone />;
  if (!access) return null;
  const { fixedAddress } = access;
  const all = fixedAddress ? [fixedAddress, ...access.addresses] : access.addresses;
  const [address, ...others] = all;
  const scanned = chosen !== null && all.includes(chosen) ? chosen : address;

  return (
    <div className="card surface">
      <div className="card-body gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="card-title">
            <Smartphone className="size-5 text-primary" />
            Phone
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
        <p className="text-sm text-base-content/70">Open the app in the browser of your phone while both devices are on the same network and this computer is on. A VPN such as Tailscale also works.</p>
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
                <dd className="select-all wrap-break-word font-mono text-xl font-semibold">
                  {address ? <LongAddress address={address} /> : 'No network found'}
                </dd>
                {others.length > 0 && (
                  <dd className="mt-1 wrap-break-word text-xs text-base-content/70">
                    {`If it does not answer, try: ${others.map((other) => `http://${other}`).join(', ')}`}
                  </dd>
                )}
                {fixedAddress && (
                  <dd className="mt-1 text-xs text-base-content/70">
                    An address with numbers can change, and the phone then needs a new code.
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
            {code && scanned && (
              <div className="surface-muted flex flex-col items-center gap-4 p-4 sm:flex-row sm:items-start">
                <QrCode
                  text={pairingAddress(scanned, code.code)}
                  label="QR code with the address and the code"
                  className="w-52 shrink-0 rounded-box"
                />
                <div className="min-w-0 space-y-3 text-sm">
                  <p>Scan it with the camera of your phone. Only the browser that opens it stays connected.</p>
                  {others.length > 0 && (
                    <label className="block space-y-1">
                      <span className="text-base-content/70">If the phone does not find the page, use another address:</span>
                      <DropdownSelect
                        aria-label="Address in the QR code"
                        className="w-full"
                        value={scanned}
                        onChange={(event) => setChosen(event.target.value)}
                      >
                        {all.map((other) => (
                          <option key={other} value={other}>
                            {other}
                          </option>
                        ))}
                      </DropdownSelect>
                    </label>
                  )}
                </div>
              </div>
            )}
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
                    {`Last used ${formatDateOnly(phone.lastUsedAt)}`}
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

/** Breaks a long name before `.local`, not inside a word. */
function LongAddress({ address }: { address: string }) {
  const end = address.indexOf('.local');
  if (end < 0) return `http://${address}`;
  return (
    <>
      {`http://${address.slice(0, end)}`}
      <wbr />
      {address.slice(end)}
    </>
  );
}

function ThisPhone() {
  const logout = useUserDataStore((state) => state.logout);
  const leave = useMutation({
    mutationFn: leavePhoneFn,
    onSuccess: logout,
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const confirmLeave = async () => {
    const confirmed = await confirmDialog('You need a new code from the computer to connect again.', {
      title: 'Disconnect this phone',
      confirmLabel: 'Disconnect',
      destructive: true,
    });
    if (confirmed) leave.mutate();
  };
  return (
    <div className="card surface">
      <div className="card-body gap-4">
        <h2 className="card-title">
          <Smartphone className="size-5 text-primary" />
          This phone
        </h2>
        <p className="text-sm text-base-content/70">This phone uses the app of your computer. Backups, the sync, and the library are only on the computer.</p>
        <Button variant="error" appearance="outline" loading={leave.isPending} onClick={() => void confirmLeave()}>
          Disconnect this phone
        </Button>
      </div>
    </div>
  );
}
