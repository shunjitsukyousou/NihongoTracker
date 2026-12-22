import Spinner from './components/ui/Spinner';
import './index.css';
import './native/native.css';
import '@fontsource-variable/inter';
import 'react-image-crop/dist/ReactCrop.css';
import 'react-toastify/dist/ReactToastify.css';
import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Route,
  RouterProvider,
} from 'react-router-dom';
import RootLayout from './components/RootLayout.tsx';
import QueryProvider from './components/QueryProvider';
import { isNativeApp } from './utils/nativeRuntime';
import { TimezoneProvider } from './contexts/TimezoneContext.tsx';
import { RouteErrorBoundary } from './components/RouteErrorBoundary';
import { setupChunkLoadRecoveryListeners } from './utils/chunkRecovery';
import { installToastDefaults } from './utils/toastDefaults';
import {
  applyAppTheme,
  canManageCustomThemes,
  getSelectedCustomTheme,
  isCustomTheme,
} from './utils/appTheme';
import type { ICustomTheme } from './types';
import { initializeMobileSession } from './offline/mobileSession';
import { loadLocalOwnerFn } from './api/trackerApi';
import { useUserDataStore } from './store/userData';
import { isMobileApp } from './utils/nativeRuntime';

function resolveInitialTheme() {
  if (typeof window === 'undefined') {
    return 'dark';
  }

  const savedTheme = localStorage.getItem('theme') || 'system';

  if (savedTheme === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }

  return savedTheme;
}

if (typeof document !== 'undefined') {
  if (isMobileApp()) document.documentElement.dataset.nativeApp = 'true';
  let palette: ICustomTheme | undefined;
  if (localStorage.getItem('theme') === 'custom') {
    try {
      const savedUser = JSON.parse(localStorage.getItem('userData') || '{}')
        ?.state?.user;
      if (canManageCustomThemes(savedUser)) {
        palette = getSelectedCustomTheme(savedUser.settings);
      }
    } catch {
      /* Ignore malformed saved state. */
    }
  }
  applyAppTheme(
    localStorage.getItem('theme') === 'custom' && isCustomTheme(palette)
      ? 'custom'
      : resolveInitialTheme(),
    palette,
  );
}

if (typeof window !== 'undefined') {
  setupChunkLoadRecoveryListeners();
  installToastDefaults();
}

const App = lazy(() => import('./App.tsx'));
const ProgramsScreen = lazy(() => import('./screens/ProgramsScreen.tsx'));
const AnkiScreen = lazy(() => import('./screens/AnkiScreen.tsx'));
const Dashboard = lazy(() => import('./components/Dashboard.tsx'));
const NativeRecordsScreen = lazy(() => import('./native/NativeRecordsScreen'));
const ListScreen = lazy(() => import('./screens/ListScreen.tsx'));
const LogScreen = lazy(() => import('./screens/LogScreen.tsx'));
const ConnectScreen = lazy(() => import('./native/ConnectScreen'));
const SessionTimerScreen = lazy(() => import('./screens/SessionTimerScreen.tsx'));
const MediaDetails = lazy(() => import('./screens/MediaDetails.tsx'));
const MediaHeader = lazy(() => import('./components/MediaHeader.tsx'));
const NotFound = lazy(() => import('./screens/NotFound.tsx'));
const NotificationsScreen = lazy(
  () => import('./screens/NotificationsScreen.tsx'),
);
const ProfileHeader = lazy(() => import('./components/ProfileHeader.tsx'));
const ProfileScreen = lazy(() => import('./screens/ProfileScreen.tsx'));
const SettingsScreen = lazy(() => import('./screens/SettingsScreen.tsx'));
const SharedLogScreen = lazy(() => import('./screens/SharedLogScreen.tsx'));
const StatsScreen = lazy(() => import('./screens/StudyStatsScreen.tsx'));
const WrappedScreen = lazy(() => import('./screens/WrappedScreen.tsx'));
const MediaCharacters = lazy(() => import('./screens/MediaCharacters.tsx'));
const GoalsScreen = lazy(() => import('./screens/GoalsScreen.tsx'));
const AchievementsScreen = lazy(
  () => import('./screens/AchievementsScreen.tsx'),
);
const BrowseScreen = lazy(() => import('./screens/BrowseScreen.tsx'));
const ListsDiscoverScreen = lazy(
  () => import('./screens/ListsDiscoverScreen.tsx'),
);
const MediaListDetailScreen = lazy(
  () => import('./screens/MediaListDetailScreen.tsx'),
);
const UserListsScreen = lazy(() => import('./screens/UserListsScreen.tsx'));
const ExtensionConnectScreen = lazy(
  () => import('./screens/ExtensionConnectScreen.tsx'),
);
const RecommendationsScreen = lazy(
  () => import('./screens/RecommendationsScreen.tsx'),
);

const StemLayout = lazy(() => import('./stem/StemLayout.tsx'));
const StemHomeScreen = lazy(() => import('./stem/screens/StemHomeScreen.tsx'));
const ReviewScreen = lazy(() => import('./stem/screens/ReviewScreen.tsx'));
const ResourceListScreen = lazy(() => import('./stem/screens/ResourceListScreen.tsx'));
const ResourceScreen = lazy(() => import('./stem/screens/ResourceScreen.tsx'));
const LogFormScreen = lazy(() => import('./stem/screens/LogFormScreen.tsx'));
const StemStatsScreen = lazy(() => import('./stem/screens/StemStatsScreen.tsx'));
const TimerScreen = lazy(() => import('./stem/screens/TimerScreen.tsx'));
const LogListScreen = lazy(() => import('./stem/screens/LogListScreen.tsx'));
const ExerciseScreen = lazy(() => import('./stem/screens/ExerciseScreen.tsx'));
const TopicScreen = lazy(() => import('./stem/screens/TopicScreen.tsx'));
const TopicTreeScreen = lazy(() => import('./stem/screens/TopicTreeScreen.tsx'));

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route
      path="/"
      element={<RootLayout />}
      errorElement={<RouteErrorBoundary />}
    >
      <Route path="/" element={<App />}>
        <Route index={true} path="/" element={<Dashboard />} />
        <Route path="login" element={<Navigate to="/" replace />} />
        <Route path="register" element={<Navigate to="/" replace />} />
        <Route path="browse" element={<BrowseScreen />} />
        <Route path="lists" element={<ListsDiscoverScreen />} />
        <Route path="lists/:listId" element={<MediaListDetailScreen />} />
        <Route path="extension/connect" element={<ExtensionConnectScreen />} />
        <Route path="/shared-log/:logId" element={<SharedLogScreen />} />
        <Route path="user/:username" element={<ProfileHeader />}>
          <Route index element={<ProfileScreen />} />
          {/* The Overview shows all activity. Keep old links working. */}
          <Route path="activity" element={<Navigate to=".." replace />} />
          <Route path="stats" element={<StatsScreen />} />
          <Route path="wrapped" element={<WrappedScreen />} />
          <Route path="list" element={<ListScreen />} />
          <Route path="lists" element={<UserListsScreen />} />
          <Route path="goals" element={<GoalsScreen />} />
          <Route path="achievements" element={<AchievementsScreen />} />
        </Route>
        {isMobileApp() && <Route path="records" element={<NativeRecordsScreen />} />}
        {isNativeApp() && <Route path="connect" element={<ConnectScreen />} />}
        {isMobileApp() && <Route path="session" element={<SessionTimerScreen />} />}
        <Route index path="log" element={<LogScreen />} />
        <Route path="notifications" element={<NotificationsScreen />} />
        <Route path="recommendations" element={<RecommendationsScreen />} />
        {!isMobileApp() && <Route path="programs" element={<ProgramsScreen />} />}
        <Route path="anki" element={<AnkiScreen />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="achievements" element={<AchievementsScreen />} />
        <Route path="stem" element={<StemLayout />}>
          <Route index element={<StemHomeScreen />} />
          <Route path="reviews" element={<ReviewScreen />} />
          <Route path="resources" element={<ResourceListScreen />} />
          <Route path="resources/:id" element={<ResourceScreen />} />
          <Route path="topics" element={<TopicTreeScreen />} />
          <Route path="topics/:id" element={<TopicScreen />} />
          <Route path="logs" element={<LogListScreen />} />
          <Route path="stats" element={<StemStatsScreen />} />
          <Route path="exercises/:id" element={<ExerciseScreen />} />
        </Route>
        <Route path="stem/log" element={<LogFormScreen />} />
        <Route path="stem/logs/:id" element={<LogFormScreen />} />
        <Route path="stem/session" element={<TimerScreen />} />
        {/* Without this route, an unknown STEM path opens an empty media page. */}
        <Route path="stem/*" element={<NotFound />} />
        <Route path=":mediaType/:mediaId/:username?" element={<MediaHeader />}>
          <Route index element={<MediaDetails />} />
          <Route path="characters" element={<MediaCharacters />} />
        </Route>
        <Route path="404" element={<NotFound />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Route>,
  ),
);

// Global click handler for Discord-style spoilers (click to reveal/hide)
document.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest('.spoiler');
  if (target) {
    target.classList.toggle('revealed');
  }
});

async function bootstrap() {
  // Google image hosts answer 429 to the Referer of the app WebView (https://localhost).
  if (isNativeApp()) {
    const referrer = document.createElement('meta');
    referrer.name = 'referrer';
    referrer.content = 'no-referrer';
    document.head.appendChild(referrer);
  }
  // Without its session, the Android app must connect to the computer again.
  if (!(await initializeMobileSession()))
    useUserDataStore.setState({ user: null });
  // The app has no sign-in. Refresh the stored owner, because an imported backup can change it.
  if (useUserDataStore.getState().user)
    void loadLocalOwnerFn()
      .then((owner) => useUserDataStore.getState().setUser(owner))
      .catch(() => undefined);

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <QueryProvider>
          <TimezoneProvider>
            <Suspense
              fallback={
                <div className="min-h-screen bg-base-200 flex items-center justify-center">
                  <Spinner size="lg" className="text-primary" />
                </div>
              }
            >
              <RouterProvider router={router} />
            </Suspense>
          </TimezoneProvider>
        </QueryProvider>
    </React.StrictMode>,
  );
}

void bootstrap();
