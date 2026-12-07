/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Bell, X, LogOut, CheckCircle2 } from 'lucide-react';
import { UserRole, InAppNotification, UserProfile } from '../../types/index.ts';
import { notificationService } from '../../services/notificationService.ts';

interface HeaderProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  activeRole: UserRole;
  currentUser: UserProfile | null;
  onSignOut: () => void;
  onOpenArchitecture: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  activeRole,
  currentUser,
  onSignOut,
}) => {
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  const fetchNotifs = async () => {
    if (!currentUser) return;
    const list = await notificationService.getNotificationsForUser(currentUser.uid);
    setNotifications(list);
  };

  useEffect(() => {
    if (!currentUser) return;
    fetchNotifs();
    const interval = setInterval(fetchNotifs, 4000);
    return () => clearInterval(interval);
  }, [currentUser?.uid]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleMarkRead = async (id: string) => {
    await notificationService.markAsRead(id);
    fetchNotifs();
  };

  const roleDisplayMap: Record<UserRole, string> = {
    student: 'Student',
    teacher: 'Faculty',
    coordinator: 'Coordinator',
    hod: 'HOD',
    admin: 'Administrator',
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 h-16">
          {/* Left: Brand Wordmark & Role Label */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => onSelectTab(activeRole === 'admin' ? 'overview' : 'dashboard')}
              className="flex items-center gap-2.5 text-left focus:outline-none cursor-pointer"
            >
              <div className="w-8 h-8 rounded bg-slate-900 text-white flex items-center justify-center font-bold text-sm tracking-tight shrink-0">
                CC
              </div>
              <div>
                <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap block">
                  CMRIT Campus Care
                </span>
                <span className="text-[10px] text-slate-500 font-medium tracking-wide uppercase block">
                  Campus Grievance System
                </span>
              </div>
            </button>

            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 mx-1" />

            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
              {roleDisplayMap[activeRole]}
            </span>
          </div>

          {/* Right: Notifications, User Profile & Sign Out */}
          <div className="flex items-center gap-2.5 shrink-0 relative">
            {/* Notification Bell */}
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className="relative p-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Notifications"
              aria-label="View notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-teal-600 ring-2 ring-white" />
              )}
            </button>

            {/* Notification Popover */}
            {showNotifications && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white border border-slate-200 rounded-lg shadow-lg z-50 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-slate-700" />
                    <span className="text-xs font-bold text-slate-900">
                      Notifications ({notifications.length})
                    </span>
                  </div>
                  <button
                    onClick={() => setShowNotifications(false)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-[11px] text-slate-500">
                  Account: <span className="font-semibold text-slate-700">{currentUser?.name || 'Verified User'}</span>
                </div>

                {notifications.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No notifications right now. You're all caught up.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto space-y-2">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`pt-2 text-xs space-y-1 ${
                          !n.isRead ? 'bg-teal-50/40 p-2 rounded' : 'p-2'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 text-[11px]">{n.title}</span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(n.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                        <p className="text-slate-600 text-[11px] leading-relaxed">{n.message}</p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="font-mono text-[10px] text-slate-500">{n.trackingNumber}</span>
                          {!n.isRead && (
                            <button
                              onClick={() => handleMarkRead(n.id)}
                              className="text-[10px] text-teal-700 hover:text-teal-900 font-semibold cursor-pointer"
                            >
                              Mark as read
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* User Profile & Sign Out Button */}
            {currentUser && (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <button
                  onClick={() => onSelectTab('profile')}
                  className="flex items-center gap-2 text-left p-1 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                  title="View Profile"
                >
                  <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-800 flex items-center justify-center font-bold text-xs uppercase shrink-0">
                    {currentUser.name ? currentUser.name.slice(0, 2) : 'CM'}
                  </div>
                  <div className="hidden md:flex flex-col text-left">
                    <span className="text-xs font-semibold text-slate-900 leading-tight">
                      {currentUser.name}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {currentUser.email}
                    </span>
                  </div>
                </button>

                <button
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 p-2 md:px-2.5 md:py-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-md transition-colors cursor-pointer"
                  title="Sign Out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
