import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Bell, CheckCheck, Settings2 } from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { EASE_SMOOTH } from '../components/common/MotionPrimitives';

function sanitizeInternalLink(url?: string): string {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/';
}

export const NotificationsPage: React.FC = () => {
  const {
    notifications,
    unreadNotificationsCount,
    markAllNotificationsRead,
    markNotificationRead,
  } = useSyntonia();

  const [prefs, setPrefs] = useState({
    socialInteractions: true,
    roommateMatches: true,
    advocacyUpdates: true,
    propertyAlerts: true,
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-bold text-xl text-[#0B1238] flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#0509F9]" />
              <span>Notifications</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {unreadNotificationsCount} unread updates
            </p>
          </div>

          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0509F9] hover:text-[#0509F9] active:scale-95 transition-all cursor-pointer"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Mark all read</span>
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-100">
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
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.18,
                  delay: Math.min(idx * 0.025, 0.14),
                  ease: EASE_SMOOTH,
                }}
              >
                <Link
                  to={sanitizeInternalLink(notif.linkTo)}
                  onClick={() => void markNotificationRead(notif.id)}
                  className={`block p-4 sm:p-5 transition-colors hover:bg-slate-50 ${
                    !notif.isRead ? 'bg-[#0509F9]/[0.03]' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {notif.title}
                        {!notif.isRead && (
                          <span className="ml-2 text-[11px] font-semibold text-[#0509F9]">
                            Unread
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">{notif.description}</p>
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
      </section>

      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-[#0509F9]" />
          <span>Notification Preferences</span>
        </h2>

        <div className="space-y-3 text-xs">
          {[
            { key: 'socialInteractions', label: 'Likes, comments, reposts & new followers' },
            { key: 'roommateMatches', label: 'Roommate messages & interest alerts' },
            { key: 'advocacyUpdates', label: 'Tenant advocacy case updates' },
            { key: 'propertyAlerts', label: 'Saved property price & status changes' },
          ].map((item) => {
            const k = item.key as keyof typeof prefs;
            return (
              <label key={item.key} className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-slate-700">{item.label}</span>
                <input
                  type="checkbox"
                  checked={prefs[k]}
                  onChange={() => setPrefs((p) => ({ ...p, [k]: !p[k] }))}
                  className="rounded text-[#0509F9]"
                />
              </label>
            );
          })}
        </div>
      </aside>
    </div>
  );
};
