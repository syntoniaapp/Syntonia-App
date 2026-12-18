import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Bell, CheckCheck, X } from 'lucide-react';
import { useSyntonia } from '../../context/SyntoniaContext';
import { EASE_SMOOTH, SlideDrawer } from '../common/MotionPrimitives';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

function sanitizeInternalLink(url?: string): string {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/';
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    notifications,
    unreadNotificationsCount,
    markAllNotificationsRead,
    markNotificationRead,
  } = useSyntonia();

  return (
    <SlideDrawer
      isOpen={isOpen}
      onClose={onClose}
      side="right"
      ariaLabel="Notifications panel"
      maxWidthClass="max-w-md"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-white">
        <div>
          <h2 className="font-display font-bold text-base sm:text-lg text-[#0B1238] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0509F9]" />
            <span>Notifications</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {unreadNotificationsCount > 0
              ? `${unreadNotificationsCount} unread update${unreadNotificationsCount === 1 ? '' : 's'}`
              : 'All caught up'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200 text-[11px] font-semibold text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] transition-colors cursor-pointer active:scale-95"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all read</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications panel"
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center transition-colors cursor-pointer active:scale-95"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Notification Items */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {notifications.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Bell className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">No notifications yet</p>
            <p className="text-xs text-slate-500">
              Likes, roommate interest, property updates, and advocacy alerts appear here.
            </p>
          </div>
        ) : (
          notifications.map((notif, idx) => (
            <motion.div
              key={notif.id}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.18, delay: Math.min(idx * 0.03, 0.18), ease: EASE_SMOOTH }}
            >
              <Link
                to={sanitizeInternalLink(notif.linkTo)}
                onClick={() => {
                  void markNotificationRead(notif.id);
                  onClose();
                }}
                className={`block px-5 py-4 transition-colors hover:bg-slate-50 ${
                  !notif.isRead ? 'bg-[#0509F9]/[0.035]' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {!notif.isRead && (
                        <span
                          className="w-2 h-2 rounded-full bg-[#0509F9] shrink-0"
                          aria-label="Unread"
                        />
                      )}
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {notif.title}
                      </p>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {notif.description}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {notif.timestamp}
                  </span>
                </div>
              </Link>
            </motion.div>
          ))
        )}
      </div>

      {/* Footer */}
      <div className="px-5 py-3.5 border-t border-slate-200 bg-[#F6F7FB]">
        <Link
          to="/notifications"
          onClick={onClose}
          className="w-full h-10 rounded-full bg-[#0509F9] text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#0407d4] transition-colors active:scale-[0.98]"
        >
          <span>View All & Preferences</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </SlideDrawer>
  );
};
