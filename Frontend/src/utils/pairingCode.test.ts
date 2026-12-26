import { expect, it } from 'vitest';
import { codeInHash, pairingAddress } from './pairingCode';

it('puts the code after #, where the server does not see it', () => {
  const address = new URL(pairingAddress('my-pc.local:3001', '012345'));
  expect(address.pathname + address.search).toBe('/');
  expect(codeInHash(address.hash)).toBe('012345');
});

it('reads only a code', () => {
  for (const hash of ['', '#', '#code=', '#code=12345', '#code=1234567', '#code=12345a', '#x&code=123456']) {
    expect(codeInHash(hash), hash).toBeNull();
  }
});
