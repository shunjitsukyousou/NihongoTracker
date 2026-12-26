import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import queryClient from '../queryClient';
import { useAchievementRevealStore } from './achievementReveal';
import { useLogCelebrationStore } from './logCelebration';
import { stopSessionTimer } from './sessionTimer';
import { ILoginResponse } from '../types';

function clearAccountState() {
  queryClient.clear();
  useAchievementRevealStore.setState({ queue: [], suspended: false });
  useLogCelebrationStore.setState({ pending: null });
}

type userDataState = {
  user: ILoginResponse | null;
  setUser: (user: ILoginResponse) => void;
  logout: () => void;
  handleTokenExpiration: () => void;
};

function mergeUserState(
  currentUser: ILoginResponse | null,
  incomingUser: ILoginResponse,
): ILoginResponse {
  if (!currentUser || currentUser._id !== incomingUser._id) {
    return incomingUser;
  }

  return {
    ...currentUser,
    ...incomingUser,
    settings: incomingUser.settings
      ? {
          ...currentUser.settings,
          ...incomingUser.settings,
        }
      : currentUser.settings,
  };
}

export const useUserDataStore = create(
  persist<userDataState>(
    (set) => ({
      user: null,
      setUser: (user: ILoginResponse) => {
        if (useUserDataStore.getState().user?._id !== user._id) clearAccountState();
        set((state) => ({ user: mergeUserState(state.user, user) }));
      },
      logout: () => {
        stopSessionTimer();
        clearAccountState();
        set({ user: null });
        useUserDataStore.persist.clearStorage();
      },
      handleTokenExpiration: () => {
        clearAccountState();
        set({ user: null });
        useUserDataStore.persist.clearStorage();
      },
    }),
    {
      name: 'userData',
    },
  ),
);
