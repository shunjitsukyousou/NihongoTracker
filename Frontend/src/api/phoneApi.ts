import axios from 'axios';
import type { ILoginResponse } from '../types';
import api from './axiosConfig';

export interface IPhoneAccess {
  enabled: boolean;
  /** Why phones cannot connect although `enabled` is true. The server tries again by itself. */
  problem: string | null;
  /** The name of the computer in the home network. It stays the same, but not each phone finds it. */
  fixedAddress: string | null;
  /** These have numbers. The address that the phone most likely reaches comes first. */
  addresses: string[];
  /** The code of now still works. It ends after some time, wrong tries, or a new phone. */
  hasCode: boolean;
  phones: { _id: string; name: string; createdAt: string; lastUsedAt: string }[];
}

export interface IPhoneCode {
  code: string;
  expiresAt: string;
}

/** Gives null in the browser of a phone, because only the computer connects phones. */
export async function getPhoneAccessFn(): Promise<IPhoneAccess | null> {
  try {
    const { data } = await api.get<IPhoneAccess>('phone');
    return data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 403) return null;
    throw error;
  }
}

export async function setPhoneAccessFn(enabled: boolean) {
  const { data } = await api.put<IPhoneAccess>('phone', { enabled });
  return data;
}

export async function createPhoneCodeFn() {
  const { data } = await api.post<IPhoneCode>('phone/code');
  return data;
}

export async function removePhoneFn(id: string) {
  const { data } = await api.delete<IPhoneAccess>(`phone/${id}`);
  return data;
}

/** Connects this phone with the code that the computer shows. The server answers with a cookie. */
export async function pairPhoneFn(code: string) {
  const name = /iPhone|iPad|Android/.exec(navigator.userAgent)?.[0];
  const { data } = await api.post<ILoginResponse>('phone/session', { code, name });
  return data;
}

export async function leavePhoneFn() {
  await api.delete('phone/session');
}
