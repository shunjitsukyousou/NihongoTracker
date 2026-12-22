import Header from './components/Header';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import NativeShell from './native/NativeShell';
import { isMobileApp } from './utils/nativeRuntime';
import MobileBottomNav from './components/MobileBottomNav';
import StemSessionBar from './stem/components/StemSessionBar';
import { useUserDataStore } from './store/userData';
import LocalOwnerGate from './contexts/LocalOwnerGate';
import { useEffect, useLayoutEffect, useRef } from 'react';

const APP_NAME = 'NihongoTracker';

const MEDIA_TYPES = new Set([
  'anime',
  'manga',
  'light-novel',
  'reading',
  'vn',
  'game',
  'video',
  'movie',
  'tv show',
  'audio',
  'book',
]);

type MediaTabSection = 'overview' | 'characters';

interface ParsedMediaTabRoute {
  key: string;
  section: MediaTabSection;
}

function parseMediaTabRoute(pathname: string): ParsedMediaTabRoute | null {
  const segments = pathname
    .split('/')
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment));

  if (segments.length < 2) {
    return null;
  }

  const mediaType = segments[0];
  const mediaId = segments[1];

  if (!MEDIA_TYPES.has(mediaType) || !mediaId) {
    return null;
  }

  if (segments.length === 2) {
    return {
      key: `${mediaType}/${mediaId}`,
      section: 'overview',
    };
  }

  if (segments.length === 3) {
    if (segments[2] === 'characters') {
      return {
        key: `${mediaType}/${mediaId}`,
        section: segments[2],
      };
    }

    return {
      key: `${mediaType}/${mediaId}/${segments[2]}`,
      section: 'overview',
    };
  }

  if (
    segments.length === 4 &&
    segments[3] === 'characters'
  ) {
    return {
      key: `${mediaType}/${mediaId}/${segments[2]}`,
      section: segments[3],
    };
  }

  return null;
}

const MEDIA_TYPE_TITLES: Record<string, string> = {
  anime: 'Anime',
  manga: 'Manga',
  'light-novel': 'Light Novel',
  vn: 'Visual Novel',
  game: 'Video Game',
  video: 'Video',
  movie: 'Movie',
  'tv show': 'TV Show',
  audio: 'Audio',
  book: 'Book',
};

const USER_SECTION_TITLES: Record<string, string> = {
  stats: 'stats',
  wrapped: 'Wrapped',
  list: 'immersion list',
  lists: 'lists',
  goals: 'goals',
};

const STEM_TITLES: Record<string, string> = {
  log: 'New STEM log',
  logs: 'STEM logs',
  exercises: 'STEM exercise',
  reviews: 'STEM reviews',
  session: 'Problem timer',
  stats: 'STEM statistics',
  resources: 'STEM resources',
  topics: 'STEM topics',
};

/** The document title of a path, or null for the bare app name. */
function getTitle(pathname: string): string | null {
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) return 'Home';


  if (segments[0] === 'settings') return 'Settings';
  if (segments[0] === 'connect') return 'Computer connection';
  if (segments[0] === 'notifications') return 'Notifications';
  if (segments[0] === 'recommendations')
    return 'Recommendations';
  if (segments[0] === 'browse') return 'Browse';
  if (segments[0] === 'programs') return 'Programs';
  if (segments[0] === 'anki') return 'Anki';
  if (segments[0] === 'stem') return STEM_TITLES[segments[1]] ?? 'STEM';

  if (segments[0] === 'lists') {
    return segments.length > 1 ? 'List' : 'Lists';
  }

  if (segments[0] === 'extension') return 'Connect extension';
  if (segments[0] === 'about') return 'About';
  if (segments[0] === 'shared-log') return 'Shared Log';

  const type = MEDIA_TYPE_TITLES[segments[0]];
  if (type) {
    return `${type} Details`;
  }

  if (segments[0] === 'user') {
    const section = USER_SECTION_TITLES[segments[2]] ?? 'profile';
    return `${segments[1] || 'User'}'s ${section}`;
  }
  if (segments[0] === 'goals') return 'Goals';
  if (segments[0] === 'log') return 'Create Log';
  if (segments[0] === 'session') return 'Session timer';
  if (segments[0] === 'records') return 'Logs';
  return null;
}

function TitleManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    const title = getTitle(pathname);
    document.title = title ? `${title} • ${APP_NAME}` : APP_NAME;
  }, [pathname]);

  return null;
}

/** Scroll positions by history entry, so Back and Forward return to the same place. */
const scrollPositions = new Map<string, number>();
const RESTORE_SCROLL_TIMEOUT_MS = 3000;

function ScrollToTop() {
  const { pathname, search, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const previousPathnameRef = useRef(pathname);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }

    return () => {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'auto';
      }
    };
  }, []);

  useLayoutEffect(() => {
    const previousPathname = previousPathnameRef.current;
    const previousMediaTab = parseMediaTabRoute(previousPathname);
    const currentMediaTab = parseMediaTabRoute(pathname);

    const isSwitchingBetweenMediaTabs =
      previousMediaTab &&
      currentMediaTab &&
      previousMediaTab.key === currentMediaTab.key &&
      previousMediaTab.section !== currentMediaTab.section;

    previousPathnameRef.current = pathname;

    if (isSwitchingBetweenMediaTabs) return;

    const save = () => scrollPositions.set(key, window.scrollY);
    const target =
      navigationType === 'POP' ? (scrollPositions.get(key) ?? 0) : 0;

    if (target === 0) {
      // Reset both window/document scroll and any app-level scroll container.
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      const main = document.querySelector('main');
      if (main) main.scrollTop = 0;
      window.addEventListener('scroll', save, { passive: true });
      return () => window.removeEventListener('scroll', save);
    }

    // The page can be shorter than the saved position until its data loads.
    // Try again when the content grows. Stop when the user takes control.
    let restoring = true;
    const restore = () => {
      window.scrollTo({ top: target, left: 0, behavior: 'auto' });
      if (Math.abs(window.scrollY - target) < 2) restoring = false;
    };
    const stop = () => {
      restoring = false;
    };
    const onScroll = () => {
      if (!restoring) save();
    };
    const observer = new ResizeObserver(() => {
      if (restoring) restore();
    });
    const main = document.querySelector('main');
    if (main) observer.observe(main);
    // A cached page already has its full height, so restore before the first paint.
    restore();
    const frame = requestAnimationFrame(restore);
    const timeout = window.setTimeout(stop, RESTORE_SCROLL_TIMEOUT_MS);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('keydown', stop);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', stop);
    };
  }, [pathname, search, hash, key, navigationType]);

  return null;
}

function App() {
  const user = useUserDataStore((state) => state.user);

  if (isMobileApp()) return <><TitleManager /><NativeShell /></>;

  return (
    <div className="app-shell mobile-nav-shell">
      <TitleManager />
      <ScrollToTop />
      {user && <Header />}
      <ToastContainer autoClose={2000} position="bottom-right" />
      <main className="min-w-0 flex-1 bg-base-200">
        {user ? <Outlet /> : <LocalOwnerGate />}
      </main>
      {user && <StemSessionBar className="sticky bottom-20 z-30 mx-auto my-2 w-[calc(100%-2rem)] max-w-xl md:bottom-4" />}
      <MobileBottomNav />
    </div>
  );
}

export default App;
