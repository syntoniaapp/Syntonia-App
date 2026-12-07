import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { SyntoniaProvider, useSyntonia } from './context/SyntoniaContext';
import { MediaViewerProvider } from './context/MediaViewerContext';
import { NavigationHistoryProvider } from './context/NavigationHistoryContext';
import { MediaLightbox } from './components/common/MediaLightbox';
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
          <Route path="/admin" element={<AdminPage />} />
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
          <BrowserRouter>
            <NavigationHistoryProvider>
              <AppRoutesWithSplash />
            </NavigationHistoryProvider>
          </BrowserRouter>
          <MediaLightbox />
        </MediaViewerProvider>
      </SyntoniaProvider>
    </MotionConfig>
  );
}
