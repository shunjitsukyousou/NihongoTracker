import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { create } from 'zustand';

interface ScreenData {
  titles: Record<string, string>;
  parents: Record<string, string>;
}

/** What screens tell the native shell from loaded data, keyed by the path that set it. */
export const useNativeTitleStore = create<ScreenData>(() => ({ titles: {}, parents: {} }));

function useScreenData(kind: keyof ScreenData, text: string | undefined | null) {
  const { pathname } = useLocation();
  useEffect(() => {
    const value = text?.trim();
    if (!value) return undefined;
    useNativeTitleStore.setState((state) => ({ [kind]: { ...state[kind], [pathname]: value } }));
    return () => {
      useNativeTitleStore.setState((state) => {
        const values = { ...state[kind] };
        delete values[pathname];
        return { [kind]: values };
      });
    };
  }, [kind, pathname, text]);
}

/**
 * Show `title` in the native header for the current path, in place of the generic route title.
 * Pass undefined while the data loads. The generic title stays until a value arrives.
 */
export const useNativeTitle = (title: string | undefined | null) => useScreenData('titles', title);

/** Back opens `path` when the app has no earlier page, in place of the parent of the route. */
export const useNativeParent = (path: string | undefined) => useScreenData('parents', path);
