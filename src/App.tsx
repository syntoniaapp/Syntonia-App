import React, { useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { SyntoniaProvider, useSyntonia } from './context/SyntoniaContext';
import { MediaViewerProvider } from './context/MediaViewerContext';
import { ProfilePictureViewerProvider } from './context/ProfilePictureViewerContext';
import { NavigationHistoryProvider } from './context/NavigationHistoryContext';
import { MediaLightbox } from './components/common/MediaLightbox';
import { ProfilePictureViewer } from './components/common/ProfilePictureViewer';
import { SplashScreen } from './components/auth/SplashScreen';
import { AppShell } from './layouts/AppShell';
import { AdminPage } from './pages/AdminPage';
import { AdvocacyPage } from './pages/AdvocacyPage';
import { AuthPage } from './pages/AuthPage';
import { CommunityPage } from './pages/CommunityPage';
import { CreatePage } from './pages/CreatePage';
import { DiscoverPage } from './pages/DiscoverPage';
import { HomePage } from './pages/HomePage';
import { MessagesPage } from './pages/MessagesPage';
import { MyPropertyRequestsPage } from './pages/MyPropertyRequestsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { PartnerPage } from './pages/PartnerPage';
import { PartnerSpacePage } from './pages/PartnerSpacePage';
import { PostDetailPage } from './pages/PostDetailPage';
import { ProfilePage } from './pages/ProfilePage';
import { PropertiesPage } from './pages/PropertiesPage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';
import { PublicProfilePage } from './pages/PublicProfilePage';
import { PulsePage } from './pages/PulsePage';
import { RoommatesPage } from './pages/RoommatesPage';
import { resolvePostAuthDestination } from './services/authService';

const SPLASH_SESSION_KEY = 'syntonia_splash_done';

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthInitialized, isDemoAuthenticated, user } = useSyntonia();
  const location = useLocation();

  if (!isAuthInitialized) {
    return null;
  }

  if (!isDemoAuthenticated) {
    return <Navigate to="/auth" replace state={{ from: location }} />;
  }

  if (user.onboardingCompleted === false) {
    return <Navigate to={resolvePostAuthDestination(user)} replace />;
  }

  return <>{children}</>;
};

const RequireOnboardingAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthInitialized, isDemoAuthenticated, user } = useSyntonia();

  if (!isAuthInitialized) {
    return null;
  }

  if (!isDemoAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  if (user.onboardingCompleted === true) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

const OnboardingEntryRedirect: React.FC = () => {
  const { user } = useSyntonia();
  return <Navigate to={resolvePostAuthDestination(user)} replace />;
};

const GuestOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthInitialized, isDemoAuthenticated, user } = useSyntonia();

  if (!isAuthInitialized) {
    return null;
  }

  if (isDemoAuthenticated) {
    return <Navigate to={resolvePostAuthDestination(user)} replace />;
  }

  return <>{children}</>;
};

const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthInitialized, isDemoAuthenticated, isVerifiedAdmin, user } = useSyntonia();
  const location = useLocation();

  if (!isAuthInitialized) {
    return null;
  }

  if (!isDemoAuthenticated) {
    return <Navigate to="/auth" replace state={{ from: location }} />;
  }

  if (!isVerifiedAdmin) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold text-rose-600 uppercase tracking-wider">
            403 Forbidden · Authorised Syntonía Administration Required
          </p>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-[#0B1238]">
            Administration Dashboard Is Restricted
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your signed-in account ({user.email || 'Member'}) does not satisfy Syntonía’s active, age-verified administrator requirements.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/profile"
            className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] transition-colors"
          >
            Go to Profile Settings
          </Link>
          <Link
            to="/"
            className="w-full sm:w-auto px-6 py-2.5 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

const AppRoutesWithSplash: React.FC = () => {
  const { isAuthInitialized } = useSyntonia();
  const [splashDone, setSplashDone] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(SPLASH_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });

  const handleSplashFinish = () => {
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ignore storage failures
    }
    setSplashDone(true);
  };

  return (
    <>
      {!splashDone && (
        <SplashScreen isAppReady={isAuthInitialized} onFinish={handleSplashFinish} />
      )}

      <Routes>
        <Route
          path="/auth"
          element={
            <GuestOnlyRoute>
              <AuthPage />
            </GuestOnlyRoute>
          }
        />
        <Route path="/auth/verify-email" element={<AuthPage />} />
        <Route
          path="/auth/:mode"
          element={
            <GuestOnlyRoute>
              <AuthPage />
            </GuestOnlyRoute>
          }
        />
        <Route
          path="/onboarding"
          element={
            <RequireOnboardingAuth>
              <OnboardingEntryRedirect />
            </RequireOnboardingAuth>
          }
        />
        <Route
          path="/onboarding/:step"
          element={
            <RequireOnboardingAuth>
              <OnboardingPage />
            </RequireOnboardingAuth>
          }
        />

        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route path="/" element={<HomePage />} />
          <Route path="/properties" element={<PropertiesPage />} />
          <Route path="/properties/:id" element={<PropertyDetailPage />} />
          <Route path="/my-requests" element={<MyPropertyRequestsPage />} />
          <Route path="/discover" element={<DiscoverPage />} />
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/post/:id" element={<PostDetailPage />} />
          <Route path="/u/:username" element={<PublicProfilePage />} />
          <Route path="/roommates" element={<RoommatesPage />} />
          <Route path="/advocacy" element={<AdvocacyPage />} />
          <Route path="/pulse" element={<PulsePage />} />
          <Route path="/partner" element={<PartnerPage />} />
          <Route path="/partner-space" element={<PartnerSpacePage />} />
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminPage />
              </RequireAdmin>
            }
          />
          <Route path="/create" element={<CreatePage />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <SyntoniaProvider>
        <MediaViewerProvider>
          <ProfilePictureViewerProvider>
            <BrowserRouter>
              <NavigationHistoryProvider>
                <AppRoutesWithSplash />
              </NavigationHistoryProvider>
            </BrowserRouter>
            <MediaLightbox />
            <ProfilePictureViewer />
          </ProfilePictureViewerProvider>
        </MediaViewerProvider>
      </SyntoniaProvider>
    </MotionConfig>
  );
}
