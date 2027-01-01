import Header from './components/Header';
import { Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import MobileBottomNav from './components/MobileBottomNav';
import CrashedTimerModal from './components/CrashedTimerModal';
import SessionBar from './components/SessionBar';
import { useUserDataStore } from './store/userData';
import LocalOwnerGate from './contexts/LocalOwnerGate';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { keepsScroll } from './utils/keepScroll';
import { getLogTypeLabel } from './utils/logTypes';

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

type MediaTabSection = 'overview' | 'characters' | 'notes';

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
    if (segments[2] === 'characters' || segments[2] === 'notes') {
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
    (segments[3] === 'characters' || segments[3] === 'notes')
  ) {
    return {
      key: `${mediaType}/${mediaId}/${segments[2]}`,
      section: segments[3],
    };
  }

  return null;
}

const USER_SECTION_TITLES: Record<string, string> = {
  stats: 'stats',
  wrapped: 'Wrapped',
  story: 'story',
  list: 'immersion list',
  lists: 'lists',
  goals: 'goals',
};

const STEM_TITLES: Record<string, string> = {
  log: 'New STEM log',
  logs: 'STEM logs',
  exercises: 'STEM exercise',
  reviews: 'STEM reviews',
  practice: 'STEM practice',
  mistakes: 'STEM mistakes',
  cards: 'Formula cards',
  session: 'Problem timer',
  stats: 'STEM statistics',
  resources: 'STEM resources',
  topics: 'STEM topics',
  notes: 'STEM notes',
  map: 'STEM map',
};

/** The document title of a path, or null for the bare app name. */
function getTitle(pathname: string): string | null {
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) return 'Home';


  if (segments[0] === 'settings') return 'Settings';
  if (segments[0] === 'notifications') return 'Notifications';
  if (segments[0] === 'recommendations')
    return 'Recommendations';
  if (segments[0] === 'browse') return 'Browse';
  if (segments[0] === 'day') return 'Day';
  if (segments[0] === 'notes') return 'Notes';
  if (segments[0] === 'programs') return segments[1] === 'find' ? 'Find my games' : 'Programs';
  if (segments[0] === 'anki') return 'Anki';
  if (segments[0] === 'quiz') return 'Quiz';
  if (segments[0] === 'check-up') return 'App check-up';
  if (segments[0] === 'whats-new') return "What's new";
  if (segments[0] === 'stem' && segments[3] === 'known') return 'What you know';
  if (segments[0] === 'stem' && segments[3] === 'skills') return 'Match skills';
  if (segments[0] === 'stem') return STEM_TITLES[segments[1]] ?? 'STEM';

  if (segments[0] === 'lists') {
    return segments.length > 1 ? 'List' : 'Lists';
  }

  if (segments[0] === 'series') return 'Series';
  if (segments[0] === 'makers') return 'Works';
  if (segments[0] === 'compare') return 'Compare titles';
  if (segments[0] === 'about') return 'About';

  const type = getLogTypeLabel(segments[0] ?? '');
  if (type) {
    return `${type} Details`;
  }

  if (segments[0] === 'user') {
    const section = USER_SECTION_TITLES[segments[2]] ?? 'profile';
    return `${segments[1] || 'User'}'s ${section}`;
  }
  if (segments[0] === 'goals') return 'Goals';
  if (segments[0] === 'log') return 'Create Log';
  if (segments[0] === 'log-check') return 'Check your logs';
  if (segments[0] === 'deleted-logs') return 'Deleted logs';
  if (segments[0] === 'bring-back') return 'Bring back from a backup';
  if (segments[0] === 'session') return 'Session timer';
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
  const { pathname, search, hash, key, state } = useLocation();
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
    if (keepsScroll(state, navigationType)) {
      save();
      window.addEventListener('scroll', save, { passive: true });
      return () => window.removeEventListener('scroll', save);
    }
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
  }, [pathname, search, hash, key, navigationType, state]);

  return null;
}

/** Lets the desktop app and the small window open a page here. */
function PageOpener() {
  const navigate = useNavigate();
  useEffect(() => {
    window.openPage = (path) => navigate(path);
    return () => {
      delete window.openPage;
    };
  }, [navigate]);
  return null;
}

function App() {
  const user = useUserDataStore((state) => state.user);


  return (
    <div className="app-shell mobile-nav-shell">
      <TitleManager />
      <ScrollToTop />
      <PageOpener />
      {user && <Header />}
      <ToastContainer autoClose={2000} position="bottom-right" />
      <main className="min-w-0 flex-1 bg-base-200">
        {user ? <Outlet /> : <LocalOwnerGate />}
      </main>
      {user && <SessionBar />}
      {user && <CrashedTimerModal />}
      <MobileBottomNav />
    </div>
  );
}

export default App;
