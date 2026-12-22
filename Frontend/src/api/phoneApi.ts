import axios from 'axios';
import api from './axiosConfig';

export interface IPhoneAccess {
  enabled: boolean;
  /** Why phones cannot connect although `enabled` is true. The server tries again by itself. */
  problem: string | null;
  /** The address that the phone most likely reaches comes first. */
  addresses: string[];
  phones: { _id: string; name: string; createdAt: string; lastUsedAt: string }[];
}

export interface IPhoneCode {
  code: string;
  expiresAt: string;
}

/** Gives null when the server cannot connect phones. */
export async function getPhoneAccessFn(): Promise<IPhoneAccess | null> {
  try {
    const { data } = await api.get<IPhoneAccess>('phone');
    return data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) return null;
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
