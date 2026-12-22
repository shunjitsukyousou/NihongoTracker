import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useNavigate } from 'react-router-dom';
import Button from '../components/ui/Button';
import Field from '../components/ui/Field';
import { answers, confirmConnection } from '../offline/connection';
import {
  getMobileAccessToken,
  moveToAddress,
  pairPhone,
  unpairPhone,
} from '../offline/mobileSession';
import queryClient from '../queryClient';
import { useUserDataStore } from '../store/userData';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import { computerAddress, parseComputerAddress } from '../utils/nativeRuntime';

/** Connects the Android app to the server on the computer. */
export default function ConnectScreen() {
  const navigate = useNavigate();
  const { setUser, logout } = useUserDataStore();
  const [paired, setPaired] = useState(Boolean(getMobileAccessToken()));
  const [address, setAddress] = useState(() =>
    computerAddress().replace(/^http:\/\//, ''),
  );
  const [code, setCode] = useState('');

  const connect = useMutation({
    // This request checks the connection, so it must also run without one.
    networkMode: 'always',
    mutationFn: async () => {
      const origin = parseComputerAddress(address);
      if (!origin) throw new Error('This address is not valid.');
      if (!(await answers(`${origin}/api/`)))
        throw new Error('The computer does not answer. Check the address, that NihongoTracker is open there, and that the phone is on the same Wi-Fi.');
      return paired && !code.trim()
        ? moveToAddress(origin)
        : pairPhone(origin, code.trim());
    },
    onSuccess: (user) => {
      confirmConnection();
      setUser(user);
      void queryClient.invalidateQueries();
      navigate('/', { replace: true });
    },
    onError: (error) => {
      // The computer removed this phone, so only a code helps.
      if (isAxiosError(error) && error.response?.status === 401) setPaired(false);
    },
  });

  const disconnect = async () => {
    const confirmed = await confirmDialog('You need a new code to connect again. Changes that the phone did not send yet wait until then.', {
      title: 'Disconnect this phone',
      confirmLabel: 'Disconnect this phone',
      destructive: true,
    });
    if (!confirmed) return;
    await unpairPhone();
    setPaired(false);
    logout();
  };

  return (
    <section className="native-auth mx-auto w-full max-w-md px-5 py-8">
      <h2 className="text-3xl font-bold">Computer connection</h2>
      <p className="mt-2 text-base-content/70">On your computer, open Settings, then Data Management, and turn on the Android app. Type the address and the code that it shows.</p>
      <form
        className="mt-6 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          connect.mutate();
        }}
      >
        <Field label="Address">
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="192.168.0.12:3001"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              required
            />
          )}
        </Field>
        <Field
          label="Code"
          hint={paired ? 'Leave this empty to change only the address.' : undefined}
        >
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="000000"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
            />
          )}
        </Field>
        {connect.error && (
          <p className="text-sm text-error" role="alert">
            {getApiErrorMessage(connect.error)}
          </p>
        )}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          loading={connect.isPending}
        >
          Connect
        </Button>
      </form>
      {paired && (
        <Button
          variant="error"
          appearance="outline"
          block
          className="mt-8"
          onClick={() => void disconnect()}
        >
          Disconnect this phone
        </Button>
      )}
    </section>
  );
}
