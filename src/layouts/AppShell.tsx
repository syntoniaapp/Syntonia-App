import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bell,
  Briefcase,
  Building2,
  Compass,
  FileSearch,
  Home,
  LogIn,
  LogOut,
  MessageSquare,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { SyntoniaLogo } from '../components/common/SyntoniaLogo';
import { GlobalBackButton } from '../components/common/GlobalBackButton';
import { PageTransition, SPRING_TACTILE } from '../components/common/MotionPrimitives';
import { NotificationDrawer } from '../components/notifications/NotificationDrawer';
import { useSyntonia } from '../context/SyntoniaContext';
import { useProfilePictureViewer } from '../context/ProfilePictureViewerContext';
import { useNavigationHistory } from '../context/NavigationHistoryContext';
import { isSharedDemoAccount } from '../services/authService';

export const AppShell: React.FC = () => {
  const {
    user,
    isVerifiedAdmin,
    isDemoAuthenticated,
    logoutDemo,
    partnerStatus,
    unreadMessagesCount,
    unreadNotificationsCount,
  } = useSyntonia();
  const [headerQuery, setHeaderQuery] = useState('');
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [avatarFailedUrl, setAvatarFailedUrl] = useState<string | null>(null);
  const { openProfilePictureViewer } = useProfilePictureViewer();
  const navigate = useNavigate();
  const location = useLocation();
  const { lastNavigationType } = useNavigationHistory();
  const isApprovedPartner = partnerStatus === 'Approved';
  const isAdmin = isVerifiedAdmin;
  const isSharedDemoSession = isDemoAuthenticated && isSharedDemoAccount(user.email);
  const isHome = location.pathname === '/';
  const isPropertyDetail = /^\/properties\/[^/]+$/.test(location.pathname);
  const showShellBackButton = !isHome && !isPropertyDetail;
  const hasOwnAvatarImage = Boolean(
    isDemoAuthenticated && user.avatarUrl && avatarFailedUrl !== user.avatarUrl
  );

  const handleOpenOwnAvatar = (e: React.SyntheticEvent) => {
    if (!isDemoAuthenticated) return;
    e.preventDefault();
    e.stopPropagation();
    openProfilePictureViewer({
      imageUrl: hasOwnAvatarImage ? user.avatarUrl : undefined,
      alt: user.fullName,
      ownerUserId: user.id,
      ownerUsername: user.username,
      isOwn: true,
      onAvatarUpdated: () => setAvatarFailedUrl(null),
      onAvatarRemoved: () => setAvatarFailedUrl(null),
    });
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = headerQuery.trim();
    if (!q) {
      navigate('/discover');
      return;
    }
    if (q.startsWith('#')) {
      navigate(`/discover?tag=${encodeURIComponent(q)}`);
    } else {
      navigate(`/discover?q=${encodeURIComponent(q)}`);
    }
  };

  const desktopPrimaryNav = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/properties', label: 'Properties', icon: Building2 },
    { to: '/my-requests', label: 'My Requests', icon: FileSearch },
    { to: '/discover', label: 'Discover', icon: Compass },
    { to: '/community', label: 'Community', icon: Users },
    { to: '/roommates', label: 'Roommates', icon: Users },
    { to: '/advocacy', label: 'Tenant Advocacy', icon: ShieldAlert },
    { to: '/pulse', label: 'Pulse Status', icon: Activity },
    ...(isApprovedPartner
      ? [{ to: '/partner-space', label: 'Partner Space', icon: Briefcase }]
      : []),
    ...(isAdmin
      ? [{ to: '/admin', label: 'Admin Desk', icon: ShieldCheck }]
      : []),
    { to: '/partner', label: isApprovedPartner ? 'Partner Portal' : 'Become a Partner', icon: Briefcase },
  ];

  const mobileNavItems = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/discover', label: 'Discover', icon: Compass, end: false },
    { to: '/advocacy', label: 'Advocacy', icon: ShieldAlert, end: false },
    ...(isApprovedPartner
      ? [{ to: '/partner-space', label: 'Partner Space', icon: Briefcase, end: false }]
      : []),
    { to: '/profile', label: 'Profile', icon: User, end: false },
  ];

  const userInitials = user.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#F6F7FB] text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Left Navigation Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="px-5 py-5 border-b border-slate-100">
          <NavLink
            to="/"
            className="inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0509F9] rounded-lg transition-transform active:scale-[0.98]"
          >
            <SyntoniaLogo />
          </NavLink>
        </div>

        <nav className="flex-1 px-3 pt-4 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
          {desktopPrimaryNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap active:scale-[0.98] ${
                    isActive
                      ? 'text-[#0509F9] font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="desktop-nav-active"
                        transition={SPRING_TACTILE}
                        className="absolute inset-0 rounded-xl bg-[#EEF1FF] -z-0"
                        aria-hidden="true"
                      />
                    )}
                    <Icon className="w-[18px] h-[18px] shrink-0 relative z-10" />
                    <span className="relative z-10">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-100 space-y-1">
            <NavLink
              to="/messages"
              className={({ isActive }) =>
                `relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap active:scale-[0.98] ${
                  isActive
                    ? 'text-[#0509F9] font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-active"
                      transition={SPRING_TACTILE}
                      className="absolute inset-0 rounded-xl bg-[#EEF1FF] -z-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="flex items-center gap-3 relative z-10">
                    <MessageSquare className="w-[18px] h-[18px] shrink-0" />
                    <span>Messages</span>
                  </span>
                  {unreadMessagesCount > 0 && (
                    <span className="relative z-10 text-xs font-mono font-semibold text-[#0509F9] tabular-nums">
                      {unreadMessagesCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>

            <NavLink
              to="/notifications"
              className={({ isActive }) =>
                `relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap active:scale-[0.98] ${
                  isActive
                    ? 'text-[#0509F9] font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-active"
                      transition={SPRING_TACTILE}
                      className="absolute inset-0 rounded-xl bg-[#EEF1FF] -z-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="flex items-center gap-3 relative z-10">
                    <Bell className="w-[18px] h-[18px] shrink-0" />
                    <span>Notifications</span>
                  </span>
                  {unreadNotificationsCount > 0 && (
                    <span className="relative z-10 text-xs font-mono font-semibold text-[#0509F9] tabular-nums">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          </div>
        </nav>

        <div className="p-3 border-t border-slate-100">
          {isDemoAuthenticated ? (
            <NavLink
              to="/profile"
              className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 transition-colors active:scale-[0.98]"
            >
              <div
                role="button"
                tabIndex={0}
                aria-label={hasOwnAvatarImage ? 'View profile picture' : 'Add profile picture'}
                onClick={handleOpenOwnAvatar}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    handleOpenOwnAvatar(e);
                  }
                }}
                className="w-9 h-9 rounded-full bg-[#0B1238] text-white flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden cursor-pointer hover:opacity-90 transition-opacity"
              >
                {hasOwnAvatarImage ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.fullName}
                    onError={() => setAvatarFailedUrl(user.avatarUrl || null)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  userInitials
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 truncate">{user.fullName}</p>
                <p className="text-xs text-slate-500 truncate">
                  {isSharedDemoSession
                    ? `Shared Demo · @${user.username}`
                    : `@${user.username} · Pulse ${user.pulseScore.toLocaleString()}`}
                </p>
              </div>
            </NavLink>
          ) : (
            <NavLink
              to="/auth/login"
              className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl bg-[#0B1238] text-white text-sm font-semibold hover:bg-slate-800 transition-colors active:scale-[0.98]"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In / Register</span>
            </NavLink>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen min-w-0">
        {/* Sticky Top Header: Mobile shows Logo + Partner CTA + Messages + Notifications; Desktop preserves Global Search */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 h-14 lg:h-16 px-2.5 sm:px-4 lg:px-8 flex items-center justify-between gap-1.5 sm:gap-4">
          {/* Mobile Brand */}
          <div className="flex items-center lg:hidden shrink-0">
            <NavLink to="/" className="shrink-0 transition-transform active:scale-95">
              <SyntoniaLogo compact />
            </NavLink>
          </div>

          {/* Desktop Global Social & Community Search (Hidden on Mobile) */}
          <form
            onSubmit={handleGlobalSearch}
            className="hidden lg:flex items-center flex-1 min-w-0 max-w-xl relative"
          >
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              aria-label="Search community"
              value={headerQuery}
              onChange={(e) => setHeaderQuery(e.target.value)}
              className="w-full h-10 pl-10 pr-24 rounded-full bg-[#F2F4F8] border border-transparent focus:bg-white focus:border-[#0509F9] focus:outline-none text-sm text-slate-900 transition-all duration-150"
            />
            <button
              type="submit"
              className="absolute right-1.5 px-3.5 py-1.5 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] transition-all active:scale-95 cursor-pointer"
            >
              Search
            </button>
          </form>

          {/* Header Actions */}
          <div className="flex items-center gap-0.5 sm:gap-2.5 shrink-0 ml-auto lg:ml-0">
            <NavLink
              to={isAdmin ? '/admin' : isApprovedPartner ? '/partner-space' : '/partner'}
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold transition-all active:scale-95 whitespace-nowrap ${
                isAdmin || isApprovedPartner
                  ? 'bg-[#EEF1FF] border border-[#0509F9]/30 text-[#0509F9] hover:bg-[#dfe5ff]'
                  : 'border border-slate-200 text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9]'
              }`}
            >
              {isAdmin ? (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <>
                  <Building2 className="w-3.5 h-3.5 shrink-0 lg:hidden" />
                  <Briefcase className="w-3.5 h-3.5 shrink-0 hidden lg:block" />
                </>
              )}
              <span className="lg:hidden">
                {isAdmin ? 'Admin Desk' : 'List Property'}
              </span>
              <span className="hidden lg:inline">
                {isAdmin ? 'Admin Desk' : isApprovedPartner ? 'Partner Space' : 'Become a Partner'}
              </span>
            </NavLink>

            <NavLink
              to="/messages"
              aria-label="Messages"
              className={`relative min-w-[34px] min-h-[34px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-full transition-all active:scale-90 ${
                location.pathname.startsWith('/messages')
                  ? 'bg-[#EEF1FF] text-[#0509F9]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
              <AnimatePresence>
                {unreadMessagesCount > 0 && (
                  <motion.span
                    key={unreadMessagesCount}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={SPRING_TACTILE}
                    className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#0509F9] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums"
                  >
                    {unreadMessagesCount}
                  </motion.span>
                )}
              </AnimatePresence>
            </NavLink>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setNotifDrawerOpen(true)}
              aria-label="Open notifications panel"
              aria-expanded={notifDrawerOpen}
              className={`relative min-w-[34px] min-h-[34px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                notifDrawerOpen || location.pathname.startsWith('/notifications')
                  ? 'bg-[#EEF1FF] text-[#0509F9]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Bell className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
              <AnimatePresence>
                {unreadNotificationsCount > 0 && (
                  <motion.span
                    key={unreadNotificationsCount}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={SPRING_TACTILE}
                    className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#0509F9] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums"
                  >
                    {unreadNotificationsCount}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            <NavLink
              to={isDemoAuthenticated ? '/profile' : '/auth/login'}
              aria-label={isDemoAuthenticated ? 'Open Profile' : 'Sign In'}
              className="hidden lg:flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full hover:bg-slate-100 transition-all active:scale-95"
            >
              <div
                role={isDemoAuthenticated ? 'button' : undefined}
                tabIndex={isDemoAuthenticated ? 0 : undefined}
                aria-label={
                  isDemoAuthenticated
                    ? hasOwnAvatarImage
                      ? 'View profile picture'
                      : 'Add profile picture'
                    : undefined
                }
                onClick={isDemoAuthenticated ? handleOpenOwnAvatar : undefined}
                onKeyDown={
                  isDemoAuthenticated
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          handleOpenOwnAvatar(e);
                        }
                      }
                    : undefined
                }
                className={`w-8 h-8 rounded-full bg-[#0B1238] text-white flex items-center justify-center text-xs font-bold overflow-hidden ${
                  isDemoAuthenticated ? 'cursor-pointer hover:opacity-90 transition-opacity' : ''
                }`}
              >
                {isDemoAuthenticated ? (
                  hasOwnAvatarImage ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName}
                      onError={() => setAvatarFailedUrl(user.avatarUrl || null)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    userInitials
                  )
                ) : (
                  <User className="w-4 h-4" />
                )}
              </div>
              <span className="hidden xl:inline text-xs font-semibold text-slate-800 whitespace-nowrap">
                {isDemoAuthenticated ? user.fullName.split(' ')[0] : 'Sign In'}
              </span>
            </NavLink>
          </div>
        </header>

        {/* Page Body with smooth route transition */}
        <main className="flex-1 pb-24 lg:pb-10">
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 lg:py-7">
            {isSharedDemoSession && (
              <div className="mb-4 rounded-xl border border-blue-200 bg-[#EEF1FF]/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <p className="text-slate-700 leading-relaxed">
                  <strong className="font-semibold text-[#0B1238]">Shared Demo Account:</strong>{' '}
                  You are exploring Syntonía in a shared preview account with sample data, not a real customer profile.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await logoutDemo();
                    navigate('/auth/login', { replace: true });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 hover:border-[#0509F9] text-slate-800 font-semibold transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Exit Demo</span>
                </button>
              </div>
            )}
            {showShellBackButton && (
              <div className="mb-3 lg:mb-4">
                <GlobalBackButton />
              </div>
            )}
            <PageTransition routeKey={location.pathname} instant={lastNavigationType === 'POP'}>
              <Outlet />
            </PageTransition>
          </div>
        </main>

        {/* Desktop Footer */}
        <footer className="hidden lg:block border-t border-slate-200 bg-white mt-auto">
          <div className="max-w-7xl mx-auto px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <div className="flex items-center gap-3">
              <span className="font-display font-bold text-[#0B1238]">Syntonía</span>
              <span aria-hidden="true">·</span>
              <span>The Smarter Way to Rent</span>
              <span aria-hidden="true">·</span>
              <span>Demonstration Build (Sample Data Only)</span>
            </div>
            <div className="flex items-center gap-5">
              <NavLink to="/properties" className="hover:text-slate-900">Properties</NavLink>
              <NavLink to="/roommates" className="hover:text-slate-900">Roommates</NavLink>
              <NavLink to="/advocacy" className="hover:text-slate-900">Tenant Advocacy</NavLink>
              <NavLink to="/partner" className="hover:text-slate-900">Become a Partner</NavLink>
              <NavLink to="/auth" className="hover:text-slate-900">Auth & Terms</NavLink>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Fixed Bottom Navigation (4 items for Ordinary Users, 5 items for Approved Partners) */}
      <nav
        aria-label="Mobile Navigation"
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 h-[62px] pb-safe px-1 grid ${
          isApprovedPartner ? 'grid-cols-5' : 'grid-cols-4'
        } items-center`}
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium transition-colors active:scale-95 ${
                  isActive ? 'text-[#0509F9] font-semibold' : 'text-slate-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="mobile-nav-active-bar"
                      transition={SPRING_TACTILE}
                      className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#0509F9]"
                      aria-hidden="true"
                    />
                  )}
                  <motion.div
                    animate={isActive ? { y: -1, scale: 1.06 } : { y: 0, scale: 1 }}
                    transition={SPRING_TACTILE}
                  >
                    <Icon className="w-5 h-5 mb-0.5" />
                  </motion.div>
                  <span className="truncate max-w-full px-0.5">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Slide-Over Notification Drawer */}
      <NotificationDrawer
        isOpen={notifDrawerOpen}
        onClose={() => setNotifDrawerOpen(false)}
      />
    </div>
  );
};
