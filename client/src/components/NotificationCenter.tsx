import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
    Bell,
    CheckCheck,
    Sparkles,
    CheckCircle2,
    XCircle,
    RotateCcw,
    ExternalLink,
    Trash2,
    X,
    Swords,
    Users,
    Trophy,
    BookOpen,
    GraduationCap,
    RefreshCw,
    ShieldAlert,
    UserPlus
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { AppNotification } from '../types';
import { api } from '../lib/api';
import { useTheme } from '../context/ThemeContext';
import { useSocket } from '../context/SocketContext';
import { isRealtimeEnabled, subscribeBroadcast } from '../lib/realtime';
import { useLanguage } from '../context/LanguageContext';
import {
    isNotificationForUserRole,
    normalizeNotificationRole,
    type EffectiveNotificationRole
} from '../utils/notificationRoleFilter';

interface NotificationCenterProps {
    currentUser?: { userId: string; name?: string; role?: string } | null;
    onNotificationClick?: (notification: AppNotification) => void;
    align?: 'left' | 'right';
}

type FilterCategory = 'all' | 'unread' | 'primary' | 'requests';

function getRoleFilterConfig(
    role: EffectiveNotificationRole,
    tx: (en: string, ar: string) => string
) {
    if (role === 'admin') {
        return {
            inboxBadge: tx('Admin Alerts', 'تنبيهات الإدارة'),
            primaryLabel: tx('Track Req', 'طلبات المسارات'),
            requestsLabel: tx('Tournaments', 'البطولات'),
            matchesPrimary: (n: AppNotification) =>
                n.type === 'track_request' || n.type === 're_request' || n.type === 'review_pending',
            matchesRequests: (n: AppNotification) =>
                n.type === 'tournament_request' || n.type === 'tournament_invite',
            emptyBody: tx(
                'Student track unlock requests and tournament approval alerts will appear here.',
                'طلبات فتح المسارات وموافقات البطولات الخاصة بالإدارة ستظهر هنا.'
            )
        };
    }

    if (role === 'teacher') {
        return {
            inboxBadge: tx('Teacher Alerts', 'تنبيهات المدرس'),
            primaryLabel: tx('Classes', 'الكلاسات'),
            requestsLabel: tx('Join Req', 'طلبات الانضمام'),
            matchesPrimary: (n: AppNotification) =>
                n.type === 'class_assigned' || n.type === 'class_member_joined' || n.type === 'challenge',
            matchesRequests: (n: AppNotification) =>
                n.type === 'class_join_request' || n.type.includes('request'),
            emptyBody: tx(
                'Student class join requests, new enrollments, and assigned curriculum updates will appear here.',
                'طلبات انضمام الطلاب للكلاسات وتحديثات المناهج المخصصة لك ستظهر هنا.'
            )
        };
    }

    return {
        inboxBadge: tx('Student Alerts', 'تنبيهات الطالب'),
        primaryLabel: tx('Quizzes', 'كويزات'),
        requestsLabel: tx('Invites & Req', 'دعوات وطلبات'),
        matchesPrimary: (n: AppNotification) =>
            n.type === 'new_quiz' || n.type === 'homework_alert',
        matchesRequests: (n: AppNotification) =>
            n.type.includes('request') || n.type === 'tournament_invite' || n.type === 'class_invite',
        emptyBody: tx(
            'When you receive homework alerts, class invites, or track approvals, they will show up here.',
            'عند استلام تنبيهات الواجبات أو دعوات الكلاسات أو موافقات المسارات ستظهر هنا.'
        )
    };
}

const NotificationCenter: React.FC<NotificationCenterProps> = ({
    currentUser,
    onNotificationClick,
    align = 'right'
}) => {
    const { isBento } = useTheme();
    const { socket } = useSocket();
    const { tx } = useLanguage();
    const [isOpen, setIsOpen] = useState(false);
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [unreadCount, setUnreadCount] = useState<number>(0);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [filter, setFilter] = useState<FilterCategory>('all');
    const dropdownRef = useRef<HTMLDivElement>(null);
    const lastSyncAtRef = useRef<number>(0);
    const lastUnreadCountRef = useRef<number>(0);
    const isOpenRef = useRef<boolean>(false);
    const navigate = useNavigate();

    useEffect(() => {
        isOpenRef.current = isOpen;
    }, [isOpen]);

    const currentUserId = currentUser?.userId;
    const currentUserRole = currentUser?.role;
    const effectiveRole = useMemo(
        () => normalizeNotificationRole(currentUserRole),
        [currentUserRole]
    );
    const roleConfig = useMemo(
        () => getRoleFilterConfig(effectiveRole, tx),
        [effectiveRole, tx]
    );

    const fetchNotifications = useCallback(async (showSpinner = false) => {
        if (!currentUserId || currentUserId === 'guest') return;
        lastSyncAtRef.current = Date.now();
        if (showSpinner) setIsLoading(true);
        try {
            const [notifRes, countRes] = await Promise.all([
                api.getNotifications(50).catch(() => ({ success: true, notifications: [] as AppNotification[] })),
                api.getUnreadNotificationCount().catch(() => ({ success: true, count: 0 }))
            ]);

            if (notifRes.success && Array.isArray(notifRes.notifications)) {
                const scopedList = notifRes.notifications.filter(n =>
                    isNotificationForUserRole(n, currentUserId, effectiveRole)
                );
                setNotifications(scopedList);

                const computedUnread = scopedList.filter(n => !n.isRead).length;
                const serverUnread = countRes.success && typeof countRes.count === 'number'
                    ? countRes.count
                    : computedUnread;
                const safeUnread = notifRes.notifications.length !== scopedList.length
                    ? computedUnread
                    : serverUnread;

                lastUnreadCountRef.current = safeUnread;
                setUnreadCount(safeUnread);
            } else if (countRes.success && typeof countRes.count === 'number') {
                lastUnreadCountRef.current = countRes.count;
                setUnreadCount(countRes.count);
            }
        } catch (err) {
            console.error('Failed to load notifications:', err);
        } finally {
            if (showSpinner) setIsLoading(false);
        }
    }, [currentUserId, effectiveRole]);

    // Lightweight background count check when dropdown is closed
    const syncUnreadCountOnly = useCallback(async () => {
        if (!currentUserId || currentUserId === 'guest') return;
        lastSyncAtRef.current = Date.now();
        try {
            const countRes = await api.getUnreadNotificationCount().catch(() => ({ success: true, count: lastUnreadCountRef.current }));
            if (countRes.success && typeof countRes.count === 'number') {
                const prev = lastUnreadCountRef.current;
                lastUnreadCountRef.current = countRes.count;
                setUnreadCount(countRes.count);
                if (countRes.count > prev) {
                    void fetchNotifications(false);
                }
            }
        } catch {
            // Non-blocking background sync
        }
    }, [currentUserId, fetchNotifications]);

    // Immediately clear stale role notifications & re-fetch whenever user or role changes
    useEffect(() => {
        let active = true;
        lastUnreadCountRef.current = 0;

        void Promise.resolve().then(() => {
            if (!active) return;
            setNotifications([]);
            setUnreadCount(0);
            setFilter('all');
            return fetchNotifications();
        });

        const interval = setInterval(() => {
            if (active && document.visibilityState === 'visible') {
                if (isOpenRef.current) {
                    void fetchNotifications();
                } else {
                    void syncUnreadCountOnly();
                }
            }
        }, 30000);

        const syncOnFocusWithCooldown = () => {
            if (!active || document.visibilityState !== 'visible') return;
            if (Date.now() - lastSyncAtRef.current < 5000) return;
            if (isOpenRef.current) {
                void fetchNotifications();
            } else {
                void syncUnreadCountOnly();
            }
        };

        window.addEventListener('focus', syncOnFocusWithCooldown);
        document.addEventListener('visibilitychange', syncOnFocusWithCooldown);

        return () => {
            active = false;
            clearInterval(interval);
            window.removeEventListener('focus', syncOnFocusWithCooldown);
            document.removeEventListener('visibilitychange', syncOnFocusWithCooldown);
        };
    }, [currentUserId, effectiveRole, fetchNotifications, syncUnreadCountOnly]);

    // Immediately sync when opening notifications dropdown
    useEffect(() => {
        if (isOpen) {
            void fetchNotifications();
        }
    }, [isOpen, fetchNotifications]);

    // Real-time push strictly filtered by both recipientId AND active role (Supabase Realtime primary, Socket.IO fallback)
    useEffect(() => {
        if (!currentUserId || currentUserId === 'guest') return;

        const handleNewNotification = (payload: AppNotification) => {
            if (!payload || !payload.notificationId) return;
            if (!isNotificationForUserRole(payload, currentUserId, effectiveRole)) return;

            let inserted = false;
            setNotifications(prev => {
                if (prev.some(n => n.notificationId === payload.notificationId)) {
                    return prev;
                }
                inserted = true;
                return [{ ...payload, isRead: false }, ...prev].slice(0, 50);
            });
            if (inserted) {
                setUnreadCount(prev => {
                    const next = prev + 1;
                    lastUnreadCountRef.current = next;
                    return next;
                });
            }
        };

        if (isRealtimeEnabled()) {
            const unsubs = [
                subscribeBroadcast(`user:${currentUserId}`, { new_notification: handleNewNotification }),
                subscribeBroadcast(`role:${effectiveRole}`, { new_notification: handleNewNotification }),
                subscribeBroadcast('notifications:all', { new_notification: handleNewNotification })
            ];
            return () => {
                unsubs.forEach(fn => fn());
            };
        }

        if (!socket) return;

        socket.on('new_notification', handleNewNotification);
        return () => {
            socket.off('new_notification', handleNewNotification);
        };
    }, [socket, currentUserId, effectiveRole]);

    // Close on click outside or Escape key
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        };

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            document.addEventListener('keydown', handleKeyDown);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    const handleMarkAsRead = (notificationId: string) => {
        setNotifications(prev =>
            prev.map(n => n.notificationId === notificationId ? { ...n, isRead: true } : n)
        );
        setUnreadCount(prev => {
            const next = Math.max(0, prev - 1);
            lastUnreadCountRef.current = next;
            return next;
        });

        api.markNotificationRead(notificationId).catch(err => {
            console.error('Error marking notification as read:', err);
        });
    };

    const handleMarkAllAsRead = () => {
        setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
        lastUnreadCountRef.current = 0;
        setUnreadCount(0);

        api.markAllNotificationsRead().catch(err => {
            console.error('Error marking all notifications as read:', err);
        });
    };

    const handleDelete = (notificationId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setNotifications(prev => {
            const target = prev.find(n => n.notificationId === notificationId);
            if (target && !target.isRead) {
                setUnreadCount(c => {
                    const next = Math.max(0, c - 1);
                    lastUnreadCountRef.current = next;
                    return next;
                });
            }
            return prev.filter(n => n.notificationId !== notificationId);
        });

        api.deleteNotification(notificationId).catch(err => {
            console.error('Error deleting notification in background:', err);
        });
    };

    const handleClearAll = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (notifications.length === 0) return;
        const ids = notifications.map(n => n.notificationId);
        setNotifications([]);
        lastUnreadCountRef.current = 0;
        setUnreadCount(0);

        Promise.allSettled(ids.map(id => api.deleteNotification(id))).catch(err => {
            console.error('Error deleting notifications:', err);
        });
    };

    const handleItemClick = (notification: AppNotification) => {
        if (!notification.isRead) {
            handleMarkAsRead(notification.notificationId);
        }

        if (onNotificationClick) {
            onNotificationClick(notification);
        }

        if (notification.link) {
            setIsOpen(false);
            navigate(notification.link);
        }
    };

    const formatTimeAgo = (dateStr: string) => {
        try {
            const date = new Date(dateStr);
            const now = new Date();
            const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

            if (diffInSeconds < 60) return 'Just now';
            if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
            if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
            if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
            return date.toLocaleDateString();
        } catch {
            return 'Recent';
        }
    };

    const getIcon = (type: string) => {
        if (isBento) {
            switch (type) {
                case 'new_quiz':
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#fde047] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <Sparkles className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
                case 'request_approved':
                case 'class_member_joined':
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#bef264] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
                case 'request_rejected':
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#fecdd3] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <XCircle className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
                case 'track_request':
                case 're_request':
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#fed7aa] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <ShieldAlert className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
                case 'class_join_request':
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#bae6fd] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <UserPlus className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
                case 'challenge':
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#fed7aa] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <Swords className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
                case 'badge':
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#93c5fd] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <Users className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
                case 'tournament_invite':
                case 'tournament_request':
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#fde047] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <Trophy className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
                case 'homework_alert':
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#fed7aa] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <BookOpen className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
                case 'class_invite':
                case 'class_assigned':
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#c4b5fd] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <GraduationCap className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
                default:
                    return (
                        <div className="w-9 h-9 rounded-xl bg-[#e2e8f0] text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center shrink-0">
                            <Bell className="w-4.5 h-4.5 stroke-[2.5]" />
                        </div>
                    );
            }
        }

        switch (type) {
            case 'new_quiz':
                return (
                    <div className="w-9 h-9 rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-500 flex items-center justify-center shrink-0 shadow-inner">
                        <Sparkles className="w-4.5 h-4.5" />
                    </div>
                );
            case 'request_approved':
            case 'class_member_joined':
                return (
                    <div className="w-9 h-9 rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0 shadow-inner">
                        <CheckCircle2 className="w-4.5 h-4.5" />
                    </div>
                );
            case 'request_rejected':
                return (
                    <div className="w-9 h-9 rounded-2xl bg-rose-500/10 dark:bg-rose-500/20 text-rose-500 flex items-center justify-center shrink-0 shadow-inner">
                        <XCircle className="w-4.5 h-4.5" />
                    </div>
                );
            case 'track_request':
            case 're_request':
                return (
                    <div className="w-9 h-9 rounded-2xl bg-teal-500/10 dark:bg-teal-500/20 text-teal-500 flex items-center justify-center shrink-0 shadow-inner">
                        <RotateCcw className="w-4.5 h-4.5" />
                    </div>
                );
            case 'class_join_request':
                return (
                    <div className="w-9 h-9 rounded-2xl bg-sky-500/15 dark:bg-sky-500/25 text-sky-500 flex items-center justify-center shrink-0 shadow-inner">
                        <UserPlus className="w-4.5 h-4.5" />
                    </div>
                );
            case 'challenge':
                return (
                    <div className="w-9 h-9 rounded-2xl bg-orange-500/10 dark:bg-orange-500/20 text-orange-500 flex items-center justify-center shrink-0 shadow-inner">
                        <Swords className="w-4.5 h-4.5" />
                    </div>
                );
            case 'badge':
                return (
                    <div className="w-9 h-9 rounded-2xl bg-cyan-500/10 dark:bg-cyan-500/20 text-cyan-500 flex items-center justify-center shrink-0 shadow-inner">
                        <Users className="w-4.5 h-4.5" />
                    </div>
                );
            case 'tournament_invite':
            case 'tournament_request':
                return (
                    <div className="w-9 h-9 rounded-2xl bg-amber-500/15 dark:bg-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-inner">
                        <Trophy className="w-4.5 h-4.5" />
                    </div>
                );
            case 'homework_alert':
                return (
                    <div className="w-9 h-9 rounded-2xl bg-orange-500/15 dark:bg-orange-500/25 text-orange-500 flex items-center justify-center shrink-0 shadow-inner">
                        <BookOpen className="w-4.5 h-4.5" />
                    </div>
                );
            case 'class_invite':
            case 'class_assigned':
                return (
                    <div className="w-9 h-9 rounded-2xl bg-sky-500/15 dark:bg-sky-500/25 text-sky-500 flex items-center justify-center shrink-0 shadow-inner">
                        <GraduationCap className="w-4.5 h-4.5" />
                    </div>
                );
            default:
                return (
                    <div className="w-9 h-9 rounded-2xl bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-500 flex items-center justify-center shrink-0 shadow-inner">
                        <Bell className="w-4.5 h-4.5" />
                    </div>
                );
        }
    };

    const filteredNotifications = notifications.filter(n => {
        if (filter === 'unread') return !n.isRead;
        if (filter === 'primary') return roleConfig.matchesPrimary(n);
        if (filter === 'requests') return roleConfig.matchesRequests(n);
        return true;
    });

    const renderContent = () => (
        <>
            {/* Compact Balanced Header */}
            <div className={`px-3.5 py-2.5 flex items-center justify-between gap-3 shrink-0 ${
                isBento
                    ? 'border-b-2 border-black bg-[#fef08a]'
                    : 'border-b border-gray-200/60 dark:border-[#f5f3ec]/10 bg-slate-50/60 dark:bg-[#1c1917]/80'
            }`}>
                <div className="flex items-center gap-2 min-w-0">
                    <div className={isBento
                        ? 'w-7 h-7 rounded-lg bg-[#bef264] text-black border-2 border-black shadow-[1.5px_1.5px_0px_#000] flex items-center justify-center shrink-0'
                        : 'w-8 h-8 rounded-xl bg-indigo-500/20 dark:bg-[#bef264]/16 text-indigo-600 dark:text-[#bef264] flex items-center justify-center shrink-0'
                    }>
                        <Bell className={`w-3.5 h-3.5 ${isBento ? 'stroke-[2.5]' : ''}`} />
                    </div>
                    <div className="min-w-0 leading-tight">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <h3 className={`text-xs font-black uppercase tracking-tight truncate ${
                                isBento ? 'text-black font-mono' : 'text-gray-900 dark:text-[#f5f3ec]'
                            }`}>
                                {tx('Notifications', 'الإشعارات')}
                            </h3>
                            <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider shrink-0 ${
                                isBento
                                    ? 'bg-white text-black border border-black'
                                    : 'bg-indigo-500/15 text-indigo-600 dark:bg-[#bef264]/15 dark:text-[#bef264]'
                            }`}>
                                {roleConfig.inboxBadge}
                            </span>
                        </div>
                        <div className={`text-[10px] font-bold truncate ${
                            isBento ? 'text-black/75 font-mono' : 'text-gray-400 dark:text-[#888177]'
                        }`}>
                            {tx(`${unreadCount} unread alert${unreadCount !== 1 ? 's' : ''}`, `${unreadCount} إشعار غير مقروء`)}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => void fetchNotifications(true)}
                        disabled={isLoading}
                        title="Refresh notifications"
                        aria-label="Refresh notifications"
                        className={`btn-unstyled w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer disabled:opacity-60 ${
                            isBento
                                ? 'bg-white text-black border-2 border-black shadow-[1.5px_1.5px_0px_#000] hover:bg-[#bef264]'
                                : 'text-gray-400 dark:text-[#a8a29e] hover:text-indigo-500 dark:hover:text-[#bef264] hover:bg-indigo-50 dark:hover:bg-[#f5f3ec]/10'
                        }`}
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                    </button>

                    {unreadCount > 0 && (
                        <button
                            type="button"
                            onClick={handleMarkAllAsRead}
                            disabled={isLoading}
                            className={`btn-unstyled h-7 px-2.5 rounded-lg text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                                isBento
                                    ? 'bg-[#bef264] text-black border-2 border-black shadow-[1.5px_1.5px_0px_#000] hover:bg-[#a3e635]'
                                    : 'bg-indigo-50 dark:bg-[#bef264]/15 text-indigo-600 dark:text-[#bef264] hover:bg-indigo-100 dark:hover:bg-[#bef264]/25'
                            }`}
                        >
                            <CheckCheck className="w-3 h-3 shrink-0" />
                            <span>{tx('Mark Read', 'تحديد كمقروء')}</span>
                        </button>
                    )}

                    {notifications.length > 0 && (
                        <button
                            type="button"
                            onClick={handleClearAll}
                            title="Clear all notifications"
                            aria-label="Clear all notifications"
                            className={`btn-unstyled w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                                isBento
                                    ? 'bg-white text-rose-600 border-2 border-black shadow-[1.5px_1.5px_0px_#000] hover:bg-rose-100'
                                    : 'text-gray-400 dark:text-[#a8a29e] hover:text-rose-500 dark:hover:text-[#fb7185] hover:bg-rose-50 dark:hover:bg-[#fb7185]/12'
                            }`}
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setIsOpen(false)}
                        className={`btn-unstyled w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                            isBento
                                ? 'bg-white text-black border-2 border-black shadow-[1.5px_1.5px_0px_#000] hover:bg-rose-100'
                                : 'text-gray-400 dark:text-[#a8a29e] hover:text-gray-600 dark:hover:text-[#f5f3ec] hover:bg-gray-100 dark:hover:bg-[#f5f3ec]/10'
                        }`}
                        aria-label="Close notifications"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {/* Role-Aware Filter Tabs */}
            <div className={`p-2 shrink-0 ${
                isBento
                    ? 'bg-[#f8fafc] border-b-2 border-black'
                    : 'bg-gray-50/70 dark:bg-[#0e0d0b] border-b border-gray-200/40 dark:border-[#f5f3ec]/8'
            }`}>
                <div className="grid grid-cols-4 gap-1 sm:gap-1.5 w-full">
                    {(['all', 'unread', 'primary', 'requests'] as FilterCategory[]).map((tab) => {
                        const count = tab === 'all'
                            ? notifications.length
                            : tab === 'unread'
                            ? unreadCount
                            : tab === 'primary'
                            ? notifications.filter(roleConfig.matchesPrimary).length
                            : notifications.filter(roleConfig.matchesRequests).length;

                        const label = tab === 'all'
                            ? tx('All', 'الكل')
                            : tab === 'unread'
                                ? tx('Unread', 'غير مقروء')
                                : tab === 'primary'
                                    ? roleConfig.primaryLabel
                                    : roleConfig.requestsLabel;

                        return (
                            <button
                                key={tab}
                                type="button"
                                onClick={() => setFilter(tab)}
                                className={`w-full py-1.5 px-1 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-tight transition-all cursor-pointer flex items-center justify-center gap-1 min-w-0 ${
                                    isBento
                                        ? filter === tab
                                            ? 'bg-[#bef264] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                            : 'bg-white text-slate-800 border-2 border-black/30 hover:border-black hover:bg-slate-100'
                                        : filter === tab
                                        ? 'bg-indigo-600 dark:bg-[#bef264] text-white dark:text-[#0a0908] shadow-sm'
                                        : 'text-gray-500 hover:bg-gray-200/70 dark:hover:bg-[#f5f3ec]/10 text-gray-700 dark:text-[#b5aea4]'
                                }`}
                            >
                                <span className="truncate">{label}</span>
                                <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black shrink-0 ${
                                    isBento
                                        ? filter === tab
                                            ? 'bg-black text-white'
                                            : 'bg-black/10 text-black'
                                        : filter === tab
                                        ? 'bg-white/25 dark:bg-[#0a0908]/20 text-white dark:text-[#0a0908]'
                                        : 'bg-gray-200 dark:bg-[#f5f3ec]/10 text-gray-600 dark:text-[#d6d0c7]'
                                }`}>
                                    {count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Notifications List */}
            <div className={`flex-1 min-h-0 max-h-[calc(100dvh-200px)] sm:max-h-[380px] overflow-y-auto custom-scrollbar ${
                isBento ? 'divide-y-2 divide-black/10' : 'divide-y divide-gray-100 dark:divide-[#f5f3ec]/8'
            }`}>
                {filteredNotifications.length === 0 ? (
                    <div className="py-8 px-5 text-center">
                        <div className={`w-12 h-12 flex items-center justify-center mx-auto mb-2.5 ${
                            isBento
                                ? 'rounded-2xl bg-[#bef264] text-black border-2 border-black shadow-[3px_3px_0px_#000]'
                                : 'rounded-2xl bg-indigo-500/10 dark:bg-[#bef264]/14 text-indigo-500 dark:text-[#bef264]'
                        }`}>
                            <Bell className={`w-5 h-5 ${isBento ? 'stroke-[2.5]' : 'opacity-70'}`} />
                        </div>
                        <h4 className={`text-xs font-black uppercase tracking-wider mb-1 ${
                            isBento ? 'text-black font-mono' : 'text-gray-900 dark:text-[#f5f3ec]'
                        }`}>
                            {filter === 'unread' ? tx('All Caught Up!', 'لا توجد إشعارات غير مقروءة!') : tx('No Notifications', 'لا توجد إشعارات')}
                        </h4>
                        <p className={`text-[11px] leading-relaxed max-w-xs mx-auto ${
                            isBento ? 'text-slate-600 font-medium' : 'text-gray-500 dark:text-[#a8a29e]'
                        }`}>
                            {filter === 'unread'
                                ? tx('You have read all alerts for this role.', 'لقد قرأت جميع التنبيهات الخاصة بهذا الحساب.')
                                : roleConfig.emptyBody}
                        </p>
                    </div>
                ) : (
                    filteredNotifications.map((notif) => (
                        <div
                            key={notif.notificationId}
                            onClick={() => handleItemClick(notif)}
                            className={`p-2.5 sm:p-3 transition-all flex items-start gap-2.5 cursor-pointer group relative ${
                                isBento
                                    ? !notif.isRead
                                        ? 'bg-[#bef264]/15 border-l-4 border-l-black hover:bg-[#bef264]/25'
                                        : 'bg-white hover:bg-slate-50'
                                    : !notif.isRead
                                    ? 'bg-indigo-500/5 dark:bg-[#bef264]/[0.06] hover:bg-gray-50/80 dark:hover:bg-[#f5f3ec]/[0.05]'
                                    : 'hover:bg-gray-50/80 dark:hover:bg-[#f5f3ec]/[0.04]'
                            }`}
                        >
                            {!notif.isRead && !isBento && (
                                <span className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-full bg-indigo-500 dark:bg-[#bef264]" />
                            )}

                            {getIcon(notif.type)}

                            <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2 mb-0.5">
                                    <h4 className={`text-xs font-black truncate ${
                                        isBento
                                            ? 'text-black'
                                            : !notif.isRead
                                            ? 'text-gray-900 dark:text-white'
                                            : 'text-gray-600 dark:text-gray-300'
                                    }`}>
                                        {notif.title}
                                    </h4>
                                    <span className={`text-[9px] sm:text-[10px] font-bold shrink-0 ${
                                        isBento ? 'text-slate-500 font-mono' : 'text-gray-400'
                                    }`}>
                                        {formatTimeAgo(notif.createdAt)}
                                    </span>
                                </div>

                                <p className={`text-xs line-clamp-2 leading-relaxed ${
                                    isBento ? 'text-slate-700 font-medium' : 'text-gray-600 dark:text-gray-300'
                                }`}>
                                    {notif.message}
                                </p>

                                {notif.note && (
                                    <div className={`mt-2 p-2 rounded-xl text-[11px] font-medium ${
                                        isBento
                                            ? 'bg-[#fed7aa] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                            : 'rounded-2xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/20 text-amber-900 dark:text-amber-200'
                                    }`}>
                                        <span className={`font-black uppercase text-[9px] block mb-0.5 ${
                                            isBento ? 'text-black' : 'text-amber-600 dark:text-amber-400'
                                        }`}>
                                            Note:
                                        </span>
                                        "{notif.note}"
                                    </div>
                                )}

                                {notif.link && (
                                    <div className={`mt-2 flex items-center gap-1 text-[10px] font-black uppercase tracking-wider group-hover:translate-x-0.5 transition-transform ${
                                        isBento ? 'text-black underline' : 'text-indigo-600 dark:text-indigo-400'
                                    }`}>
                                        <span>
                                            {notif.type === 'tournament_invite'
                                                ? tx('View & Join Tournament', 'عرض والانضمام للبطولة')
                                                : notif.type === 'class_join_request'
                                                    ? tx('Review Class Request', 'مراجعة طلب الانضمام')
                                                    : notif.type === 'track_request' || notif.type === 're_request'
                                                        ? tx('Review Track Request', 'مراجعة طلب المسار')
                                                        : tx('View details', 'عرض التفاصيل')}
                                        </span>
                                        <ExternalLink className="w-3 h-3" />
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-col items-center gap-1 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                                <button
                                    type="button"
                                    onClick={(e) => handleDelete(notif.notificationId, e)}
                                    className={`p-1.5 rounded-xl transition-all cursor-pointer ${
                                        isBento
                                            ? 'bg-white text-rose-600 border-2 border-black shadow-[1.5px_1.5px_0px_#000] hover:bg-rose-100'
                                            : 'text-gray-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10'
                                    }`}
                                    title="Delete notification"
                                    aria-label="Delete notification"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </>
    );

    return (
        <div className="relative shrink-0" ref={dropdownRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={`relative h-9 w-9 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 ${
                    isBento
                        ? 'bg-[#93c5fd] text-black border-2 border-black shadow-[2px_2px_0px_#000] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[3px_3px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_1px_0px_#000]'
                        : 'bg-gray-100/80 hover:bg-gray-200/80 dark:bg-[#1c1917] dark:hover:bg-[#24201c] text-gray-700 dark:text-[#bae6fd] hover:scale-105 active:scale-95 shadow-sm border border-gray-200/50 dark:border-[#f5f3ec]/12'
                }`}
                title="Notifications"
                aria-label="View notifications"
            >
                <Bell className={`w-4 h-4 ${isBento ? 'stroke-[2.5]' : ''}`} />
                {unreadCount > 0 && (
                    <span className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 text-white rounded-full text-[9px] font-black flex items-center justify-center ${
                        isBento
                            ? 'bg-[#f43f5e] border-2 border-black shadow-[1px_1px_0px_#000]'
                            : 'bg-red-500 dark:bg-[#fb7185] dark:text-[#0a0908] shadow-lg shadow-red-500/30 animate-pulse'
                    }`}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div className={`hidden sm:flex flex-col absolute ${
                    align === 'left' ? 'left-0 origin-top-left' : 'right-0 sm:-right-4 origin-top-right'
                } top-[calc(100%+8px)] w-[420px] max-w-[calc(100vw-24px)] z-[100] overflow-hidden max-h-[min(540px,calc(100vh-100px))] animate-in fade-in slide-in-from-top-2 duration-200 ${
                    isBento
                        ? 'bg-white text-black border-2 border-black shadow-[6px_6px_0px_#000] rounded-2xl'
                        : 'bg-white/95 dark:bg-[#141210] backdrop-blur-2xl dark:backdrop-blur-none rounded-3xl shadow-2xl dark:shadow-[0_8px_0_#050504] border border-gray-200 dark:border-[1.5px] dark:border-[#2b2722]'
                }`}>
                    {renderContent()}
                </div>
            )}

            {isOpen && (
                <>
                    <div
                        className="sm:hidden fixed inset-0 z-[9998] bg-black/50 dark:bg-black/75 backdrop-blur-xs animate-in fade-in duration-200"
                        onClick={() => setIsOpen(false)}
                    />

                    <div
                        className={`sm:hidden fixed top-[calc(60px+env(safe-area-inset-top,0px))] left-3 right-3 max-w-[420px] mx-auto z-[9999] overflow-hidden flex flex-col max-h-[calc(100dvh-76px-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] animate-in fade-in slide-in-from-top-3 duration-200 ${
                            isBento
                                ? 'bg-white text-black border-3 border-black shadow-[6px_6px_0px_#000] rounded-2xl'
                                : 'bg-white/95 dark:bg-[#141210] backdrop-blur-2xl dark:backdrop-blur-none rounded-3xl shadow-2xl dark:shadow-[0_8px_0_#050504] border border-gray-200/80 dark:border-[1.5px] dark:border-[#2b2722]'
                        }`}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {renderContent()}
                    </div>
                </>
            )}
        </div>
    );
};

export default NotificationCenter;
