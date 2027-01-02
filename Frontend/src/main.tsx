import Spinner from './components/ui/Spinner';
import './index.css';
import '@fontsource-variable/inter';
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
import { TimezoneProvider } from './contexts/TimezoneContext.tsx';
import { RouteErrorBoundary } from './components/RouteErrorBoundary';
import { setupChunkLoadRecoveryListeners } from './utils/chunkRecovery';
import { installToastDefaults } from './utils/toastDefaults';
import { installKeptCovers } from './utils/keptCovers';
import { installNumberFields } from './utils/numberFields';
import { readScannedCode } from './utils/pairingCode';
import { loadLocalOwnerFn } from './api/trackerApi';
import { useUserDataStore } from './store/userData';

if (typeof window !== 'undefined') {
  setupChunkLoadRecoveryListeners();
  installToastDefaults();
  installKeptCovers();
  installNumberFields();
  readScannedCode();
  // A second scan can open in the same tab, which does not load the page again.
  window.addEventListener('hashchange', readScannedCode);
}

const App = lazy(() => import('./App.tsx'));
const CompareScreen = lazy(() => import('./screens/CompareScreen.tsx'));
const SeriesScreen = lazy(() => import('./screens/SeriesScreen.tsx'));
const MediaNotes = lazy(() => import('./screens/MediaNotes.tsx'));
const NotePageScreen = lazy(() => import('./screens/NotePageScreen.tsx'));
const MakerScreen = lazy(() => import('./screens/MakerScreen.tsx'));
const DayScreen = lazy(() => import('./screens/DayScreen.tsx'));
const LibraryScreen = lazy(() => import('./screens/LibraryScreen.tsx'));
const FindGamesScreen = lazy(() => import('./screens/FindGamesScreen.tsx'));
const AnkiScreen = lazy(() => import('./screens/AnkiScreen.tsx'));
const QuizScreen = lazy(() => import('./screens/QuizScreen.tsx'));
const CheckUpScreen = lazy(() => import('./screens/CheckUpScreen.tsx'));
const WhatsNewScreen = lazy(() => import('./screens/WhatsNewScreen.tsx'));
const Dashboard = lazy(() => import('./components/Dashboard.tsx'));
const ListScreen = lazy(() => import('./screens/ListScreen.tsx'));
const LogScreen = lazy(() => import('./screens/LogScreen.tsx'));
const LogCheckScreen = lazy(() => import('./screens/LogCheckScreen.tsx'));
const DeletedLogsScreen = lazy(() => import('./screens/DeletedLogsScreen.tsx'));
const BringBackScreen = lazy(() => import('./screens/BringBackScreen.tsx'));
const SessionTimerScreen = lazy(() => import('./screens/SessionTimerScreen.tsx'));
const SmallWindowScreen = lazy(() => import('./screens/SmallWindowScreen.tsx'));
const MediaDetails = lazy(() => import('./screens/MediaDetails.tsx'));
const MediaHeader = lazy(() => import('./components/MediaHeader.tsx'));
const NotFound = lazy(() => import('./screens/NotFound.tsx'));
const NotificationsScreen = lazy(
  () => import('./screens/NotificationsScreen.tsx'),
);
const ProfileHeader = lazy(() => import('./components/ProfileHeader.tsx'));
const ProfileScreen = lazy(() => import('./screens/ProfileScreen.tsx'));
const SettingsScreen = lazy(() => import('./screens/SettingsScreen.tsx'));
const StatsScreen = lazy(() => import('./screens/StudyStatsScreen.tsx'));
const WrappedScreen = lazy(() => import('./screens/WrappedScreen.tsx'));
const StoryScreen = lazy(() => import('./screens/StoryScreen.tsx'));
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
const RecommendationsScreen = lazy(
  () => import('./screens/RecommendationsScreen.tsx'),
);

const StemLayout = lazy(() => import('./stem/StemLayout.tsx'));
const StemHomeScreen = lazy(() => import('./stem/screens/StemHomeScreen.tsx'));
const ReviewScreen = lazy(() => import('./stem/screens/ReviewScreen.tsx'));
const PracticeScreen = lazy(() => import('./stem/screens/PracticeScreen.tsx'));
const MistakesScreen = lazy(() => import('./stem/screens/MistakesScreen.tsx'));
const CardsScreen = lazy(() => import('./stem/screens/CardsScreen.tsx'));
const ResourceListScreen = lazy(() => import('./stem/screens/ResourceListScreen.tsx'));
const ResourceScreen = lazy(() => import('./stem/screens/ResourceScreen.tsx'));
const LogFormScreen = lazy(() => import('./stem/screens/LogFormScreen.tsx'));
const StemStatsScreen = lazy(() => import('./stem/screens/StemStatsScreen.tsx'));
const TimerScreen = lazy(() => import('./stem/screens/TimerScreen.tsx'));
const LogListScreen = lazy(() => import('./stem/screens/LogListScreen.tsx'));
const ExerciseScreen = lazy(() => import('./stem/screens/ExerciseScreen.tsx'));
const TopicScreen = lazy(() => import('./stem/screens/TopicScreen.tsx'));
const MatchSkillsScreen = lazy(() => import('./stem/screens/MatchSkillsScreen.tsx'));
const KnownSkillsScreen = lazy(() => import('./stem/screens/KnownSkillsScreen.tsx'));
const MapScreen = lazy(() => import('./stem/screens/MapScreen.tsx'));
const StemNotesScreen = lazy(() => import('./stem/screens/StemNotesScreen.tsx'));
const TopicTreeScreen = lazy(() => import('./stem/screens/TopicTreeScreen.tsx'));

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route
      path="/"
      element={<RootLayout />}
      errorElement={<RouteErrorBoundary />}
    >
      {/* The small window has no header and no navigation. */}
      <Route path="small-window" element={<SmallWindowScreen />} />
      <Route path="/" element={<App />}>
        <Route index={true} path="/" element={<Dashboard />} />
        <Route path="browse" element={<BrowseScreen />} />
        <Route path="lists" element={<ListsDiscoverScreen />} />
        <Route path="lists/:listId" element={<MediaListDetailScreen />} />
        <Route path="compare" element={<CompareScreen />} />
        <Route path="series/:mediaType/:mediaId" element={<SeriesScreen />} />
        <Route path="notes/:pageId" element={<NotePageScreen />} />
        <Route path="makers/:makerId" element={<MakerScreen />} />
        <Route path="user/:username" element={<ProfileHeader />}>
          <Route index element={<ProfileScreen />} />
          {/* The Overview shows all activity. Keep old links working. */}
          <Route path="activity" element={<Navigate to=".." replace />} />
          <Route path="stats" element={<StatsScreen />} />
          <Route path="wrapped" element={<WrappedScreen />} />
          <Route path="story" element={<StoryScreen />} />
          <Route path="list" element={<ListScreen />} />
          <Route path="lists" element={<UserListsScreen />} />
          <Route path="goals" element={<GoalsScreen />} />
          <Route path="achievements" element={<AchievementsScreen />} />
        </Route>
        <Route path="session" element={<SessionTimerScreen />} />
        <Route index path="log" element={<LogScreen />} />
        <Route path="log-check" element={<LogCheckScreen />} />
        <Route path="deleted-logs" element={<DeletedLogsScreen />} />
        <Route path="bring-back" element={<BringBackScreen />} />
        <Route path="notifications" element={<NotificationsScreen />} />
        <Route path="recommendations" element={<RecommendationsScreen />} />
        <Route path="day" element={<DayScreen />} />
        <Route path="library" element={<LibraryScreen />} />
        <Route path="library/find" element={<FindGamesScreen />} />
        <Route path="programs" element={<Navigate to="/library" replace />} />
        <Route path="programs/find" element={<Navigate to="/library/find" replace />} />
        <Route path="anki" element={<AnkiScreen />} />
        <Route path="quiz" element={<QuizScreen />} />
        <Route path="check-up" element={<CheckUpScreen />} />
        <Route path="whats-new" element={<WhatsNewScreen />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="achievements" element={<AchievementsScreen />} />
        <Route path="stem" element={<StemLayout />}>
          <Route index element={<StemHomeScreen />} />
          <Route path="reviews" element={<ReviewScreen />} />
          <Route path="practice" element={<PracticeScreen />} />
          <Route path="mistakes" element={<MistakesScreen />} />
          <Route path="cards" element={<CardsScreen />} />
          <Route path="resources" element={<ResourceListScreen />} />
          <Route path="resources/:id" element={<ResourceScreen />} />
          <Route path="resources/:id/skills" element={<MatchSkillsScreen />} />
          <Route path="map" element={<MapScreen />} />
          <Route path="map/:id" element={<MapScreen />} />
          <Route path="notes" element={<StemNotesScreen />} />
          <Route path="topics" element={<TopicTreeScreen />} />
          <Route path="topics/:id" element={<TopicScreen />} />
          <Route path="topics/:id/known" element={<KnownSkillsScreen />} />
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
          <Route path="notes" element={<MediaNotes />} />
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

function bootstrap() {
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

bootstrap();
