import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { pairPhoneFn } from '../api/phoneApi';
import { useUserDataStore } from '../store/userData';
import { getApiErrorMessage } from '../utils/apiError';
import { takeScannedCode } from '../utils/pairingCode';
import Button from './ui/Button';
import Field from './ui/Field';

/** Asks for the code of the computer, in the browser of a phone that is not connected yet. */
export default function PhoneConnect() {
  const setUser = useUserDataStore((state) => state.setUser);
  const [code, setCode] = useState('');
  const connect = useMutation({ mutationFn: pairPhoneFn, onSuccess: setUser });
  const { mutate } = connect;

  useEffect(() => {
    const connectWithScan = () => {
      const scanned = takeScannedCode();
      if (scanned) mutate(scanned);
    };
    connectWithScan();
    // `main.tsx` listens first and keeps the code.
    window.addEventListener('hashchange', connectWithScan);
    return () => window.removeEventListener('hashchange', connectWithScan);
  }, [mutate]);

  return (
    <section className="mx-auto w-full max-w-md px-5 py-12">
      <h1 className="text-3xl font-bold">Connect this phone</h1>
      <p className="mt-2 text-base-content/70">
        On your computer, open Settings, then Data Management. Press &quot;Show code&quot; under &quot;Phone&quot;. Scan the picture with the camera of this phone, or type the code here.
      </p>
      <form
        className="mt-6 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          connect.mutate(code.trim());
        }}
      >
        <Field label="Code">
          {(id) => (
            <input
              id={id}
              className="input input-lg w-full font-mono tracking-widest focus:input-primary"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="000000"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
            />
          )}
        </Field>
        {connect.error && (
          <p className="text-sm text-error" role="alert">
            {getApiErrorMessage(connect.error)}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" block loading={connect.isPending}>
          Connect
        </Button>
      </form>
    </section>
  );
}
