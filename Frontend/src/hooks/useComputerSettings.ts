import { useQuery } from '@tanstack/react-query';
import { getComputerSettingsFn } from '../api/settingsFileApi';
import { usePhoneAccess } from './usePhoneAccess';

export const COMPUTER_SETTINGS_KEY = ['computerSettings'];

/** The settings file of this computer. Null on a phone and for a server without the file. */
export function useComputerSettings() {
  const { data: computer } = usePhoneAccess();
  const { data } = useQuery({
    queryKey: COMPUTER_SETTINGS_KEY,
    queryFn: getComputerSettingsFn,
    enabled: Boolean(computer),
  });
  return computer === null ? null : data;
}
