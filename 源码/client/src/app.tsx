import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';

import { Skeleton } from '@client/src/components/ui/skeleton';
import Layout from './components/Layout';
import EntryPage from './pages/wenyan/EntryPage';
import NotFound from './pages/NotFound/NotFound';

const MenuPage = lazy(() => import('@client/src/pages/wenyan/MenuPage'));
const AnnouncementsPage = lazy(() => import('@client/src/pages/wenyan/AnnouncementsPage'));
const GroupSelectPage = lazy(() => import('@client/src/pages/wenyan/GroupSelectPage'));
const WordSelectPage = lazy(() => import('@client/src/pages/wenyan/WordSelectPage'));
const AmountPage = lazy(() => import('@client/src/pages/wenyan/AmountPage'));
const QuizPage = lazy(() => import('@client/src/pages/wenyan/QuizPage'));
const GamesPage = lazy(() => import('@client/src/pages/wenyan/GamesPage'));
const ComboStartPage = lazy(() => import('@client/src/pages/wenyan/ComboStartPage'));
const MatchPage = lazy(() => import('@client/src/pages/wenyan/MatchPage'));
const ChallengeSetupPage = lazy(() => import('@client/src/pages/wenyan/ChallengeSetupPage'));
const ResultPage = lazy(() => import('@client/src/pages/wenyan/ResultPage'));
const RecordsPage = lazy(() => import('@client/src/pages/wenyan/RecordsPage'));
const MyStatsPage = lazy(() => import('@client/src/pages/wenyan/MyStatsPage'));
const RecordDetailPage = lazy(() => import('@client/src/pages/wenyan/RecordDetailPage'));
const WrongQuestionsPage = lazy(() => import('@client/src/pages/wenyan/WrongQuestionsPage'));
const WrongBookPage = lazy(() => import('@client/src/pages/wenyan/WrongBookPage'));
const WrongReviewSetupPage = lazy(() => import('@client/src/pages/wenyan/WrongReviewSetupPage'));
const LeaderboardPage = lazy(() => import('@client/src/pages/wenyan/LeaderboardPage'));
const ClassWrongPage = lazy(() => import('@client/src/pages/wenyan/ClassWrongPage'));
const DictionaryPage = lazy(() => import('@client/src/pages/wenyan/DictionaryPage'));
const DictionaryWordPage = lazy(() => import('@client/src/pages/wenyan/DictionaryWordPage'));
const WorkPage = lazy(() => import('@client/src/pages/wenyan/WorkPage'));
const MasteryMapPage = lazy(() => import('@client/src/pages/wenyan/MasteryMapPage'));
const MasteryGroupPage = lazy(() => import('@client/src/pages/wenyan/MasteryGroupPage'));
const AdminPage = lazy(() => import('@client/src/pages/admin/AdminPage'));

const PageFallback = () => (
  <div className="mx-auto min-h-[100dvh] w-full max-w-[520px] px-4 py-4">
    <div className="mb-4 flex items-center gap-3">
      <Skeleton className="size-11 rounded-xl bg-white/10" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-5 w-1/2 bg-white/10" />
        <Skeleton className="h-3 w-1/3 bg-white/10" />
      </div>
    </div>
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-white/10 bg-wy-card p-4">
          <Skeleton className="h-5 w-2/3 bg-white/10" />
          <Skeleton className="mt-3 h-4 w-full bg-white/10" />
          <Skeleton className="mt-2 h-4 w-3/4 bg-white/10" />
        </div>
      ))}
    </div>
  </div>
);

const page = (node: ReactNode) => (
  <Suspense fallback={<PageFallback />}>{node}</Suspense>
);

const RoutesComponent = () => {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<EntryPage />} />
        <Route path="menu" element={page(<MenuPage />)} />
        <Route path="announcements" element={page(<AnnouncementsPage />)} />
        <Route path="select" element={page(<GroupSelectPage />)} />
        <Route path="words" element={page(<WordSelectPage />)} />
        <Route path="amount" element={page(<AmountPage />)} />
        <Route path="quiz" element={page(<QuizPage />)} />
        <Route path="challenge" element={page(<ChallengeSetupPage />)} />
        <Route path="games" element={page(<GamesPage />)} />
        <Route path="combo" element={page(<ComboStartPage />)} />
        <Route path="match" element={page(<MatchPage />)} />
        <Route path="result" element={page(<ResultPage />)} />
        <Route path="records" element={page(<RecordsPage />)} />
        <Route path="stats" element={page(<MyStatsPage />)} />
        <Route path="records/:sessionId" element={page(<RecordDetailPage />)} />
        <Route path="wrong-questions" element={page(<WrongQuestionsPage />)} />
        <Route path="wrong-review" element={page(<WrongReviewSetupPage />)} />
        <Route path="wrong-book" element={page(<WrongBookPage />)} />
        <Route path="leaderboard" element={page(<LeaderboardPage />)} />
        <Route path="class-wrong" element={page(<ClassWrongPage />)} />
        <Route path="dictionary" element={page(<DictionaryPage />)} />
        <Route path="dictionary/:word" element={page(<DictionaryWordPage />)} />
        <Route path="works/:id" element={page(<WorkPage />)} />
        <Route path="map" element={page(<MasteryMapPage />)} />
        <Route path="map/:group" element={page(<MasteryGroupPage />)} />
        <Route path="admin" element={page(<AdminPage />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
};

export default RoutesComponent;
