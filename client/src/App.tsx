import CampusSky from './components/CampusSky'
import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import { SocketProvider } from './context/SocketContext';
import { NotificationProvider } from './context/NotificationContext';
import { ChatProvider } from './context/ChatContext';
import { NavArrangementProvider } from './context/NavArrangementContext';
import { UserProfileModalProvider } from './context/UserProfileModalContext';
import { SecretGameProvider } from './context/SecretGameContext';
import { ProtectedRoute, AdminRoute, StaffRoute } from './components/RouteGuards';
import MainLayout from './layouts/MainLayout';
import PageLoader from './components/PageLoader.tsx';
import { AiJobProvider } from './contexts/AiJobContext';
import ErrorBoundary from './components/common/ErrorBoundary';
import usePageTitle from './hooks/usePageTitle';

// Lazy load all pages for better code splitting and performance
// Critical pages (login/register) loaded first, others loaded on demand
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const DemoLoginPage = lazy(() => import('./pages/DemoLoginPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

// Dashboard and core pages
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));

// Admin pages
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const TeacherQuizRevisionPage = lazy(() => import('./pages/TeacherQuizRevisionPage'));
const ProctoringTelemetryPage = lazy(() => import('./pages/ProctoringTelemetryPage'));
const AiJsonStudioPage = lazy(() => import('./pages/AiJsonStudioPage'));

const TournamentInviteRedirect: React.FC = () => {
    const { tournamentId } = useParams<{ tournamentId: string }>();
    return <Navigate to={tournamentId ? `/tournaments?invite=${encodeURIComponent(tournamentId)}` : '/tournaments'} replace />;
};

// Feature pages - loaded on demand
const LeaderboardPage = lazy(() => import('./pages/LeaderboardPage'));
const ShopPage = lazy(() => import('./pages/ShopPage'));
const SocialPage = lazy(() => import('./pages/SocialPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const TournamentsPage = lazy(() => import('./pages/TournamentsPage'));
const SkillTracksPage = lazy(() => import('./pages/SkillTracksPage'));
const DailyChallengePage = lazy(() => import('./pages/DailyChallengePage'));
const ClassPage = lazy(() => import('./pages/ClassPage'));
const JoinClassPage = lazy(() => import('./pages/JoinClassPage'));

// Quiz and game pages
const QuizTakingPage = lazy(() => import('./pages/QuizTakingPage'));
const QuizResultsPage = lazy(() => import('./pages/QuizResultsPage'));
const AsyncChallengePage = lazy(() => import('./pages/AsyncChallengePage'));
const VsGamePage = lazy(() => import('./pages/VsGamePage'));
const BadgeTreeDetailPage = lazy(() => import('./pages/BadgeTreeDetailPage'));
const ClassroomPage = lazy(() => import('./pages/ClassroomPage'));

import ScrollToTop from './components/ScrollToTop';
import { useAuth } from './context/AuthContext';
import { useLanguage } from './context/LanguageContext';

// Helper to keep page titles updated as route changes
const PageTitleManager: React.FC = () => {
  usePageTitle();
  return null;
};

// Sync account language preference and ask first-login / legacy users cleanly
const LanguageAccountSync: React.FC = () => {
  const { currentUser, isLoading, updateUser } = useAuth();
  const { registerAccountSync } = useLanguage();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      registerAccountSync(currentUser, isLoading, updateUser);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [currentUser, isLoading, updateUser, registerAccountSync]);

  return null;
};


const App: React.FC = () => {

  // Mobile Performance: Preload critical pages after initial render
  useEffect(() => {
    // Only preload on mobile devices to save bandwidth
    const isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    if (isMobile) {
      // Preload Dashboard page chunk (most common destination after login)
      const preloadTimer = setTimeout(() => {
        import('./pages/DashboardPage').catch(() => {
          // Preload failed, not critical
        });
      }, 2000); // Wait 2 seconds after initial load

      return () => clearTimeout(preloadTimer);
    }
  }, []);

  return (
    <ErrorBoundary>
      <Router>
        <CampusSky />
        <ScrollToTop />
        <AuthProvider>
          <LanguageAccountSync />
          <PageTitleManager />
          <NotificationProvider>
            <SocketProvider>
              <DataProvider>
                <ChatProvider>
                  <NavArrangementProvider>
                    <UserProfileModalProvider>
                      <SecretGameProvider>
                        <AiJobProvider>
                        <Suspense fallback={<PageLoader />}>
                          <Routes>
                            {/* Public Routes */}
                            <Route path="/login" element={<LoginPage />} />
                            <Route path="/register" element={<RegisterPage />} />
                            <Route path="/verify-email" element={<RegisterPage />} />
                            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                            <Route path="/demo" element={<DemoLoginPage />} />
                            <Route path="/live-demo" element={<DemoLoginPage />} />

                            {/* Async Challenge (Can be accessed with link) */}
                            <Route path="/challenge/:token" element={
                              <ProtectedRoute>
                                <AsyncChallengePage />
                              </ProtectedRoute>
                            } />

                            {/* Admin Route */}
                            <Route path="/admin" element={
                              <AdminRoute>
                                <AdminDashboardPage />
                              </AdminRoute>
                            } />

                            <Route path="/admin/proctoring/:attemptId" element={<AdminRoute><ProctoringTelemetryPage /></AdminRoute>} />
                            <Route path="/attempts/:attemptId/inspect" element={<ProtectedRoute><ProctoringTelemetryPage /></ProtectedRoute>} />

                            <Route path="/admin/quiz/:quizId/revision" element={
                              <AdminRoute>
                                <TeacherQuizRevisionPage />
                              </AdminRoute>
                            } />

                            <Route path="/admin/json-studio" element={
                              <StaffRoute>
                                <AiJsonStudioPage />
                              </StaffRoute>
                            } />
                            <Route path="/json-studio" element={
                              <StaffRoute>
                                <AiJsonStudioPage />
                              </StaffRoute>
                            } />

                            {/* User Routes wrapped in MainLayout */}
                            <Route element={<MainLayout />}>
                              {/* Public Browsing Routes */}
                              <Route path="/" element={<DashboardPage />} />
                              <Route path="/dashboard" element={<DashboardPage />} />
                              <Route path="/teacher" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
                              <Route path="/quizzes" element={<DashboardPage />} />
                              <Route path="/leaderboard" element={<LeaderboardPage />} />
                              <Route path="/tracks" element={<SkillTracksPage />} />
                              <Route path="/tournaments" element={<TournamentsPage />} />
                              <Route path="/t/:tournamentId" element={<TournamentInviteRedirect />} />
                              <Route path="/badge-tree/:treeId" element={<BadgeTreeDetailPage />} />
                              <Route path="/live-arena" element={<ClassroomPage />} />
                              <Route path="/live-arena/room/:pin" element={<ClassroomPage />} />
                              <Route path="/classroom" element={<ClassroomPage />} />
                              <Route path="/classroom/room/:pin" element={<ClassroomPage />} />
                              <Route path="/profile/:userId" element={<ProfilePage />} />

                              {/* Protected Routes (require login) */}
                              <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
                              <Route path="/quiz/:quizId" element={<ProtectedRoute><QuizTakingPage /></ProtectedRoute>} />
                              <Route path="/results" element={<ProtectedRoute><QuizResultsPage /></ProtectedRoute>} />
                              <Route path="/game/vs" element={<ProtectedRoute><VsGamePage /></ProtectedRoute>} />
                              <Route path="/shop" element={<ProtectedRoute><ShopPage /></ProtectedRoute>} />
                              <Route path="/social" element={<ProtectedRoute><SocialPage /></ProtectedRoute>} />
                              <Route path="/analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
                              <Route path="/daily" element={<ProtectedRoute><DailyChallengePage /></ProtectedRoute>} />
                              <Route path="/clans" element={<ProtectedRoute><ClassPage /></ProtectedRoute>} />
                              <Route path="/classes" element={<ProtectedRoute><ClassPage /></ProtectedRoute>} />
                              <Route path="/classes/join/:inviteCode" element={<ProtectedRoute><JoinClassPage /></ProtectedRoute>} />
                              <Route path="/clans/join/:inviteCode" element={<ProtectedRoute><JoinClassPage /></ProtectedRoute>} />

                              {/* Custom 404 Not Found Route */}
                              <Route path="*" element={<NotFoundPage />} />
                            </Route>
                          </Routes>
                        </Suspense>
                      </AiJobProvider>
                      </SecretGameProvider>
                    </UserProfileModalProvider>
                  </NavArrangementProvider>
                </ChatProvider>
              </DataProvider>
            </SocketProvider>
          </NotificationProvider>
        </AuthProvider>
      </Router>
    </ErrorBoundary>
  );
};

export default App;

