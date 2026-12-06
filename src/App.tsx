import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { SyntoniaProvider } from './context/SyntoniaContext';
import { MediaViewerProvider } from './context/MediaViewerContext';
import { NavigationHistoryProvider } from './context/NavigationHistoryContext';
import { MediaLightbox } from './components/common/MediaLightbox';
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
import { PartnerPage } from './pages/PartnerPage';
import { PartnerSpacePage } from './pages/PartnerSpacePage';
import { ProfilePage } from './pages/ProfilePage';
import { PropertiesPage } from './pages/PropertiesPage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';
import { PublicProfilePage } from './pages/PublicProfilePage';
import { PulsePage } from './pages/PulsePage';
import { RoommatesPage } from './pages/RoommatesPage';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <SyntoniaProvider>
        <MediaViewerProvider>
          <BrowserRouter>
            <NavigationHistoryProvider>
              <Routes>
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/auth/:mode" element={<AuthPage />} />

                <Route element={<AppShell />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/properties" element={<PropertiesPage />} />
                  <Route path="/properties/:id" element={<PropertyDetailPage />} />
                  <Route path="/my-requests" element={<MyPropertyRequestsPage />} />
                  <Route path="/discover" element={<DiscoverPage />} />
                  <Route path="/community" element={<CommunityPage />} />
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
            </NavigationHistoryProvider>
          </BrowserRouter>
          <MediaLightbox />
        </MediaViewerProvider>
      </SyntoniaProvider>
    </MotionConfig>
  );
}
