const PATH = '/small-window';
/** The parameter of Home that opens the log form of a play session. */
export const LOG_SESSION = 'log-session';

declare global {
  interface Window {
    /** Opens a page without a reload. The desktop app and the small window call it. */
    openPage?: (path: string) => void;
  }
}

/** Opens the small window. The desktop app keeps it on top of other windows, and a browser cannot. */
export const openSmallWindow = () => window.open(PATH, 'nihongotracker-timer', 'popup,width=320,height=220');

/** Opens a page from the small window in the main window. */
export function openInMainWindow(path: string) {
  const main = window.opener as Window | null;
  if (main && !main.closed && main.openPage) {
    main.openPage(path);
    main.focus();
  } else {
    // The desktop app catches this and shows its main window.
    window.open(path, '_blank');
  }
}
