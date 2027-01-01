import CampusRobin from '../components/CampusRobin'
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
    Users,
    GraduationCap,
    MonitorPlay,
    BookOpen,
    Trophy,
    Award,
    Check,
    Zap,
    LogOut,
    Activity,
    Route,
    Settings,
    Menu,
    X,
    Home,
    ArrowRight,
    ShieldAlert,
    Inbox,
    AlertTriangle,
    Layers,
    Sliders,
    Palette,
    ChevronDown,
    Sparkles,
    ArrowUpRight,
    Search,
    RefreshCw,
    ExternalLink,
    type LucideIcon
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import type { UserData, Quiz, AttemptData } from '../types/index.ts';
import { api } from '../lib/api.ts';
import NotificationCenter from './NotificationCenter.tsx';
import Avatar from './Avatar.tsx';
import BuddyAvatarBadge from './buddy/BuddyAvatarBadge';
import { AmbientBackground } from './AmbientBackground.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useData } from '../context/DataContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
    AdaptiveBentoWorkspace,
    type BentoModuleDefinition
} from './workspace/AdaptiveBentoWorkspace.tsx';

// Import Admin Sub-Components
import UserManagement from './admin/UserManagement.tsx';
import ClassManagement from './admin/ClassManagement.tsx';
import PresentationLibraryManager from './presentation/PresentationLibraryManager.tsx';
import ReviewManagement from './admin/ReviewManagement.tsx';
import DailyChallengeManagement from './admin/DailyChallengeManagement.tsx';
import TournamentManagement from './admin/TournamentManagement.tsx';
import QuestionAnalyticsManagement from './admin/QuestionAnalyticsManagement.tsx';
import CohortAnalyticsManagement from './admin/CohortAnalyticsManagement.tsx';
import LiveProctoringManagement from './admin/LiveProctoringManagement.tsx';
import BadgeManagement from './admin/BadgeManagement.tsx';

import RoadManager from './admin/RoadManager';
import QuizManager from '../pages/QuizManager';
import AdminSettings from './AdminSettings.tsx';
import TrackRequestManagement from './admin/TrackRequestManagement.tsx';

type AdminTab =
    | 'main'
    | 'users'
    | 'classes'
    | 'presentations'
    | 'quizzes'
    | 'road'
    | 'badges'
    | 'daily'
    | 'tournaments'
    | 'reviews'
    | 'track-requests'
    | 'question-analytics'
    | 'cohort-analytics'
    | 'live-proctoring';

interface NavItem {
    id: AdminTab;
    label: string;
    icon: LucideIcon;
    badge?: number | string;
    badgeAlert?: boolean;
}

type QueueStatus = 'loading' | 'success' | 'error';

interface QueueSlice<T> {
    status: QueueStatus;
    data: T | null;
    error: string | null;
}

interface NavGroup {
    title: string;
    items: NavItem[];
}

interface AdminDashboardProps {
    currentUser: UserData;
    users: UserData[];
    quizzes: Quiz[];
    attempts: AttemptData[];
    onRefresh: () => void | Promise<void>;
    onLogout: () => void;
}

const ALLOWED_ADMIN_TABS: AdminTab[] = [
    'main',
    'users',
    'classes',
    'presentations',
    'quizzes',
    'road',
    'badges',
    'daily',
    'tournaments',
    'reviews',
    'track-requests',
    'question-analytics',
    'cohort-analytics',
    'live-proctoring'
];

const AdminDashboard: React.FC<AdminDashboardProps> = ({
    currentUser,
    users,
    quizzes,
    attempts,
    onRefresh,
    onLogout
}) => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { isBento, theme, openThemeModal } = useTheme();
    const { tx, isArabic } = useLanguage();
    const currentThemeLabel = theme === 'campus' ? 'Night Campus' : theme === 'bento' ? 'Neo-Brutalist' : 'Noir Studio';
    const { skillTracks, platformStats } = useData();

    const [isSettingsDropdownOpen, setIsSettingsDropdownOpen] = useState(false);
    const settingsDropdownRef = useRef<HTMLDivElement>(null);

    const tabParam = searchParams.get('tab');
    const selectedTab: AdminTab = useMemo(
        () => (tabParam && ALLOWED_ADMIN_TABS.includes(tabParam as AdminTab) ? (tabParam as AdminTab) : 'main'),
        [tabParam]
    );

    const setSelectedTab = useCallback((nextTab: AdminTab) => {
        setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            if (nextTab === 'main') next.delete('tab');
            else next.set('tab', nextTab);
            return next;
        }, { replace: true });
    }, [setSearchParams]);

    const [reviewsQueue, setReviewsQueue] = useState<QueueSlice<AttemptData[]>>({
        status: 'loading',
        data: null,
        error: null
    });
    const [trackRequestsQueue, setTrackRequestsQueue] = useState<QueueSlice<number>>({
        status: 'loading',
        data: null,
        error: null
    });
    const reviewsReqIdRef = useRef(0);
    const trackRequestsReqIdRef = useRef(0);

    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
    const [notification, setNotification] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);

    // Quick-Preview Local Filters (Stage 2 fast actions before opening full tab)
    const [quickUserQuery, setQuickUserQuery] = useState('');
    const [quickQuizQuery, setQuickQuizQuery] = useState('');

    const stats = useMemo(() => {
        const safeAttempts = Array.isArray(attempts) ? attempts : [];
        const safeUsers = Array.isArray(users) ? users : [];
        const safeQuizzes = Array.isArray(quizzes) ? quizzes : [];
        const totalScore = safeAttempts.reduce((acc, curr) => acc + (curr?.score || 0), 0);
        const totalAttempts = platformStats?.totalAttempts ?? safeAttempts.length;
        const hasAttempts = totalAttempts > 0;
        const fallbackAvgScore = safeAttempts.length > 0 ? Math.round(totalScore / safeAttempts.length) : null;
        const rawAvgScore = hasAttempts ? (platformStats?.avgScore ?? fallbackAvgScore) : null;
        const avgScore = typeof rawAvgScore === 'number' && Number.isFinite(rawAvgScore) ? rawAvgScore : null;
        const teacherCount = safeUsers.filter(u => u.role === 'teacher').length;
        const adminCount = safeUsers.filter(u => u.role === 'admin').length;
        const passed = safeAttempts.filter(a => a?.passed).length;
        const passRate = safeAttempts.length > 0 ? Math.round((passed / safeAttempts.length) * 100) : null;

        return {
            totalUsers: platformStats?.totalUsers ?? safeUsers.length,
            totalQuizzes: safeQuizzes.length,
            totalAttempts,
            avgScore,
            teacherCount,
            adminCount,
            passRate
        };
    }, [attempts, users, quizzes, platformStats]);

    const formatPercentOrDash = useCallback(
        (value: number | null) => (value === null ? '—' : `${value}%`),
        []
    );

    const loadPendingReviews = useCallback(async () => {
        const reqId = ++reviewsReqIdRef.current;
        setReviewsQueue(prev => ({ ...prev, status: 'loading', error: null }));
        try {
            const reviews = await api.getPendingReviews();
            if (reqId !== reviewsReqIdRef.current) return;
            setReviewsQueue({
                status: 'success',
                data: Array.isArray(reviews) ? reviews : [],
                error: null
            });
        } catch (error) {
            if (reqId !== reviewsReqIdRef.current) return;
            console.error('Failed to load pending reviews:', error);
            setReviewsQueue({
                status: 'error',
                data: null,
                error: error instanceof Error ? error.message : 'Failed to load pending reviews'
            });
        }
    }, []);

    const loadPendingTrackRequests = useCallback(async () => {
        const reqId = ++trackRequestsReqIdRef.current;
        setTrackRequestsQueue(prev => ({ ...prev, status: 'loading', error: null }));
        try {
            const trackReqRes = await api.getTrackRequests('pending', currentUser.userId);
            if (reqId !== trackRequestsReqIdRef.current) return;
            setTrackRequestsQueue({
                status: 'success',
                data: Array.isArray(trackReqRes?.requests) ? trackReqRes.requests.length : 0,
                error: null
            });
        } catch (error) {
            if (reqId !== trackRequestsReqIdRef.current) return;
            console.error('Failed to load pending track requests:', error);
            setTrackRequestsQueue({
                status: 'error',
                data: null,
                error: error instanceof Error ? error.message : 'Failed to load track requests'
            });
        }
    }, [currentUser.userId]);

    const loadPendingData = useCallback(async () => {
        await Promise.allSettled([
            loadPendingReviews(),
            loadPendingTrackRequests()
        ]);
    }, [loadPendingReviews, loadPendingTrackRequests]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (settingsDropdownRef.current && !settingsDropdownRef.current.contains(event.target as Node)) {
                setIsSettingsDropdownOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsSettingsDropdownOpen(false);
            }
        };
        if (isSettingsDropdownOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            document.addEventListener('keydown', handleKeyDown);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isSettingsDropdownOpen]);

    useEffect(() => {
        const refreshTimer = setTimeout(() => {
            void loadPendingData();
        }, 0);
        return () => clearTimeout(refreshTimer);
    }, [loadPendingData]);

    const handleNotification = useCallback((type: 'success' | 'error' | 'warning', message: string) => {
        setNotification({ type, message });
        setTimeout(() => setNotification(null), 3000);
    }, []);

    const handleRefresh = useCallback(async () => {
        await Promise.allSettled([
            Promise.resolve(onRefresh()),
            loadPendingData()
        ]);
    }, [loadPendingData, onRefresh]);

    const pendingReviewsList = useMemo(() => reviewsQueue.data ?? [], [reviewsQueue.data]);
    const pendingTrackRequestsCount = trackRequestsQueue.data ?? 0;

    const navItems: NavGroup[] = [
        {
            title: 'Overview & Content',
            items: [
                { id: 'users', label: 'Users', icon: Users },
                { id: 'classes', label: 'Classes', icon: GraduationCap },
                { id: 'presentations', label: 'Presentations', icon: MonitorPlay },
                { id: 'quizzes', label: 'Quizzes', icon: BookOpen },
                { id: 'road', label: 'Roads', icon: Route },
                { id: 'badges', label: 'Badges', icon: Award }
            ]
        },
        {
            title: 'Analytics & Proctoring',
            items: [
                { id: 'live-proctoring', label: 'Live Proctoring', icon: ShieldAlert },
                { id: 'cohort-analytics', label: 'Cohort Intelligence', icon: Layers },
                { id: 'question-analytics', label: 'Error Diagnostics', icon: AlertTriangle }
            ]
        },
        {
            title: 'Engagement',
            items: [
                {
                    id: 'track-requests',
                    label: 'Track Requests',
                    icon: Inbox,
                    badge: trackRequestsQueue.status === 'error'
                        ? '!'
                        : trackRequestsQueue.status === 'success'
                            ? pendingTrackRequestsCount
                            : undefined,
                    badgeAlert: trackRequestsQueue.status === 'error' || pendingTrackRequestsCount > 0
                },
                { id: 'daily', label: 'Daily Challenges', icon: Zap },
                { id: 'tournaments', label: 'Tournaments', icon: Trophy },
                {
                    id: 'reviews',
                    label: 'Reviews',
                    icon: Check,
                    badge: reviewsQueue.status === 'error'
                        ? '!'
                        : reviewsQueue.status === 'success'
                            ? pendingReviewsList.length
                            : undefined,
                    badgeAlert: reviewsQueue.status === 'error' || pendingReviewsList.length > 0
                }
            ]
        }
    ];

    const currentTabTitle = useMemo(() => {
        switch (selectedTab) {
            case 'users': return 'User Management';
            case 'classes': return 'Class Management & Assignments';
            case 'presentations': return 'Presentations & Sample JSON Hub';
            case 'quizzes': return 'Quiz Manager';
            case 'live-proctoring': return 'Live Proctoring & Telemetry Monitor';
            case 'cohort-analytics': return 'Student Cohort & Tier Analytics';
            case 'question-analytics': return 'Question Error Analytics';
            case 'road': return 'Roads & Tracks';
            case 'badges': return 'Badge Management';
            case 'track-requests': return 'Track Access Requests';
            case 'daily': return 'Daily Challenges';
            case 'tournaments': return 'Tournaments';
            case 'reviews': return 'Reviews & Grading';
            default: return 'Command Mosaic';
        }
    }, [selectedTab]);

    const previewBoxClass = isBento
        ? 'bg-white border-2 border-black shadow-[2px_2px_0px_#000] text-black'
        : 'bg-[#1c1917] border border-[#2f2a24] text-[#f5f3ec]';

    const previewInputClass = isBento
        ? 'bg-white text-black placeholder:text-slate-500 border-2 border-black focus:outline-none'
        : 'bg-[#0e0d0b] text-[#f5f3ec] placeholder:text-[#78716c] border border-[#2f2a24] focus:outline-none focus:border-[#bef264]';

    const previewPrimaryBtn = isBento
        ? 'bg-[#bef264] hover:bg-[#a3e635] text-black border-2 border-black shadow-[2px_2px_0px_#000] font-mono font-black'
        : 'bg-[#bef264] hover:bg-[#d2fa8a] text-[#0a0908] font-black';

    const previewSecondaryBtn = isBento
        ? 'bg-white hover:bg-[#fef08a] text-black border-2 border-black shadow-[2px_2px_0px_#000] font-mono font-black'
        : 'bg-[#24201c] hover:bg-[#2e2924] text-[#f5f3ec] border border-[#3a342e] font-bold';

    // --- All 13 Admin Modules Configured for 3-Stage Bento Workspace ---
    const bentoModules: BentoModuleDefinition[] = useMemo(() => {
        const safeUsers = Array.isArray(users) ? users : [];
        const safeQuizzes = Array.isArray(quizzes) ? quizzes : [];
        const safeAttempts = Array.isArray(attempts) ? attempts : [];
        const safeTracks = Array.isArray(skillTracks) ? skillTracks : [];
        const totalModulesCount = safeTracks.reduce((sum, t) => sum + (t.modules?.length || 0), 0);

        const filteredQuickUsers = (() => {
            const q = quickUserQuery.trim().toLowerCase();
            const list = q
                ? safeUsers.filter(u =>
                    (u.name || '').toLowerCase().includes(q) ||
                    (u.email || '').toLowerCase().includes(q) ||
                    (u.userId || '').toLowerCase().includes(q) ||
                    (u.role || '').toLowerCase().includes(q)
                )
                : safeUsers;
            return list.slice(0, 4);
        })();

        const filteredQuickQuizzes = (() => {
            const q = quickQuizQuery.trim().toLowerCase();
            const list = q
                ? safeQuizzes.filter(qz =>
                    (qz.title || '').toLowerCase().includes(q) ||
                    (qz.category || '').toLowerCase().includes(q)
                )
                : safeQuizzes;
            return list.slice(0, 4);
        })();

        const recentAttempts = [...safeAttempts]
            .sort((a, b) => new Date(b.completedAt || 0).getTime() - new Date(a.completedAt || 0).getTime())
            .slice(0, 4);

        return [
            {
                id: 'users',
                title: 'User Management',
                shortTitle: 'Users',
                category: 'Directory & Roles',
                subtitle: 'Search learners, promote teachers/admins, unlock tracks, and inspect account progress.',
                icon: Users,
                accent: 'sky',
                defaultWeight: 'lg',
                badge: stats.totalUsers,
                metrics: [
                    { label: 'Users', value: stats.totalUsers },
                    { label: 'Teachers', value: stats.teacherCount },
                    { label: 'Admins', value: stats.adminCount }
                ],
                inlineAction: {
                    label: tx('Manage Accounts →', 'إدارة الحسابات ←')
                },
                renderPreview: ({ openCenterTab }) => (
                    <div className="space-y-3">
                        <div className="flex flex-wrap gap-2">
                            <div className="relative flex-1 min-w-[180px]">
                                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
                                <input
                                    type="text"
                                    value={quickUserQuery}
                                    onChange={(e) => setQuickUserQuery(e.target.value)}
                                    placeholder="Quick search user by name, email, or role..."
                                    className={`w-full pl-8 pr-3 py-2 rounded-xl text-xs font-bold ${previewInputClass}`}
                                />
                            </div>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`min-h-10 px-4 py-2 rounded-xl text-xs uppercase tracking-wider cursor-pointer shrink-0 ${previewPrimaryBtn}`}
                            >
                                Full User Table ⤢
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {filteredQuickUsers.map(u => (
                                <div key={u.userId} className={`p-2.5 rounded-xl flex items-center justify-between gap-2 ${previewBoxClass}`}>
                                    <div className="min-w-0">
                                        <div className="text-xs font-black truncate">{u.name || u.userId}</div>
                                        <div className="text-[10px] opacity-70 truncate">{u.email || u.userId}</div>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase shrink-0 ${
                                        isBento ? 'bg-[#fde047] text-black border border-black' : 'bg-white/10 text-[#fde047]'
                                    }`}>
                                        {u.role || 'student'}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <UserManagement
                        users={users}
                        attempts={attempts}
                        currentUser={currentUser}
                        onRefresh={handleRefresh}
                        onNotification={handleNotification}
                    />
                )
            },
            {
                id: 'quizzes',
                title: 'Quiz Bank & Studio',
                shortTitle: 'Quizzes',
                category: 'Assessment Engine',
                subtitle: 'Create, import, edit, and organize quizzes, question pools, and AI-refined JSON assessments.',
                icon: BookOpen,
                accent: 'yellow',
                defaultWeight: 'lg',
                badge: stats.totalQuizzes,
                metrics: [
                    { label: 'Quizzes', value: stats.totalQuizzes },
                    { label: 'Attempts', value: stats.totalAttempts },
                    { label: 'Avg', value: formatPercentOrDash(stats.avgScore) }
                ],
                inlineAction: {
                    label: 'AI JSON Studio ↗',
                    onClick: () => navigate('/admin/json-studio')
                },
                renderPreview: ({ openCenterTab }) => (
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative flex-1 min-w-[180px]">
                                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
                                <input
                                    type="text"
                                    value={quickQuizQuery}
                                    onChange={(e) => setQuickQuizQuery(e.target.value)}
                                    placeholder="Quick filter quizzes by title or category..."
                                    className={`w-full pl-8 pr-3 py-2 rounded-xl text-xs font-bold ${previewInputClass}`}
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => navigate('/admin/json-studio')}
                                className={`min-h-10 px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${previewSecondaryBtn}`}
                            >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>AI JSON Studio</span>
                            </button>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`min-h-10 px-4 py-2 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewPrimaryBtn}`}
                            >
                                Open Quiz Manager ⤢
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {filteredQuickQuizzes.map(qz => (
                                <div key={qz.id} className={`p-2.5 rounded-xl flex items-center justify-between gap-2 ${previewBoxClass}`}>
                                    <div className="min-w-0">
                                        <div className="text-xs font-black truncate">{qz.title}</div>
                                        <div className="text-[10px] opacity-70 truncate">
                                            {qz.category || 'General'} · {qz.questions?.length || 0} Qs
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={openCenterTab}
                                        className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer shrink-0 ${previewSecondaryBtn}`}
                                    >
                                        Edit
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <QuizManager
                        currentUser={currentUser}
                        onRefresh={handleRefresh}
                        onNotification={handleNotification}
                        quizzes={quizzes}
                    />
                )
            },
            {
                id: 'track-requests',
                title: 'Track Access Requests',
                shortTitle: 'Track Req',
                category: 'Approvals',
                subtitle: 'Approve or decline student requests to unlock restricted curriculum tracks with custom notes.',
                icon: Inbox,
                accent: 'peach',
                defaultWeight: 'lg',
                badge: trackRequestsQueue.status === 'error'
                    ? '!'
                    : trackRequestsQueue.status === 'success'
                        ? pendingTrackRequestsCount
                        : undefined,
                badgeAlert: trackRequestsQueue.status === 'error' || pendingTrackRequestsCount > 0,
                metrics: [
                    {
                        label: 'Pending',
                        value: trackRequestsQueue.status === 'error'
                            ? tx('Error', 'خطأ')
                            : trackRequestsQueue.status === 'loading' && trackRequestsQueue.data === null
                                ? '…'
                                : pendingTrackRequestsCount
                    },
                    { label: 'Tracks', value: safeTracks.length }
                ],
                inlineAction: trackRequestsQueue.status === 'error'
                    ? {
                        label: tx('Retry Queue', 'إعادة المحاولة'),
                        onClick: () => void loadPendingTrackRequests()
                    }
                    : {
                        label: trackRequestsQueue.status === 'loading' && trackRequestsQueue.data === null
                            ? tx('Checking…', 'جاري التحقق…')
                            : pendingTrackRequestsCount > 0
                                ? `Review ${pendingTrackRequestsCount} Pending`
                                : 'Open Queue'
                    },
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
                        {trackRequestsQueue.status === 'error' ? (
                            <div className={`flex-1 min-w-[min(100%,180px)] p-3 rounded-xl border-rose-500/50 ${previewBoxClass}`}>
                                <div className="text-xs font-black uppercase flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                                    <span>{tx('Could not load track requests', 'تعذر تحميل طلبات المسارات')}</span>
                                </div>
                                <p className="text-[11px] opacity-80 mt-1">
                                    {trackRequestsQueue.error || tx('The pending queue could not be fetched. Retry before assuming zero pending.', 'تعذر جلب قائمة الانتظار. أعد المحاولة.')}
                                </p>
                            </div>
                        ) : trackRequestsQueue.status === 'loading' && trackRequestsQueue.data === null ? (
                            <div className={`flex-1 min-w-[min(100%,180px)] p-3 rounded-xl flex items-center gap-2 text-xs font-bold ${previewBoxClass}`}>
                                <RefreshCw className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                                <span>{tx('Loading pending track requests…', 'جاري تحميل طلبات المسارات…')}</span>
                            </div>
                        ) : (
                            <div className={`flex-1 min-w-[min(100%,180px)] p-3 rounded-xl ${previewBoxClass}`}>
                                <div className="text-xs font-black uppercase">
                                    {pendingTrackRequestsCount > 0
                                        ? `${pendingTrackRequestsCount} student track unlock request${pendingTrackRequestsCount > 1 ? 's' : ''} awaiting review`
                                        : 'All track access requests are currently resolved!'}
                                </div>
                                <p className="text-[11px] opacity-75 mt-1">
                                    Approving a request unlocks the track road and notifies the student immediately.
                                </p>
                            </div>
                        )}
                        <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto ms-auto">
                            <button
                                type="button"
                                onClick={() => void loadPendingTrackRequests()}
                                disabled={trackRequestsQueue.status === 'loading'}
                                className={`min-h-10 px-3 py-2 rounded-xl text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${previewSecondaryBtn}`}
                                title={tx('Retry track requests', 'تحديث طلبات المسارات')}
                                aria-label={tx('Retry track requests', 'تحديث طلبات المسارات')}
                            >
                                <RefreshCw className={`w-4 h-4 ${trackRequestsQueue.status === 'loading' ? 'animate-spin' : ''}`} aria-hidden="true" />
                                {trackRequestsQueue.status === 'error' && <span>{tx('Retry', 'إعادة')}</span>}
                            </button>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`min-h-10 px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider cursor-pointer text-center max-w-full ${previewPrimaryBtn}`}
                            >
                                Review Queue ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <TrackRequestManagement
                        currentUser={currentUser}
                        onNotification={handleNotification}
                        onRefresh={handleRefresh}
                    />
                )
            },
            {
                id: 'classes',
                title: 'Classes & Teachers',
                shortTitle: 'Classes',
                category: 'Classroom Ops',
                subtitle: 'Create cohorts, assign teachers and curriculum tracks, and manage enrolled student rosters.',
                icon: GraduationCap,
                accent: 'lime',
                defaultWeight: 'lg',
                metrics: [
                    { label: 'Teachers', value: stats.teacherCount },
                    { label: 'Tracks', value: safeTracks.length }
                ],
                inlineAction: {
                    label: 'Manage Classes →'
                },
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
                        <div className="grid grid-cols-2 gap-2 flex-1 min-w-[min(100%,180px)]">
                            <div className={`p-3 rounded-xl ${previewBoxClass}`}>
                                <div className="text-[10px] font-black uppercase opacity-70">Active Teachers</div>
                                <div className="text-xl font-black mt-0.5">{stats.teacherCount}</div>
                            </div>
                            <div className={`p-3 rounded-xl ${previewBoxClass}`}>
                                <div className="text-[10px] font-black uppercase opacity-70">Curriculum Tracks</div>
                                <div className="text-xl font-black mt-0.5">{safeTracks.length}</div>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={openCenterTab}
                            className={`min-h-10 px-3.5 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer ms-auto max-w-full ${previewPrimaryBtn}`}
                        >
                            Create / Assign Classes ⤢
                        </button>
                    </div>
                ),
                renderWorkspace: () => (
                    <ClassManagement
                        users={users}
                        currentUser={currentUser}
                        onRefresh={handleRefresh}
                        onNotification={handleNotification}
                    />
                )
            },
            {
                id: 'road',
                title: 'Roads & Skill Tracks',
                shortTitle: 'Roads',
                category: 'Curriculum',
                subtitle: 'Structure subjects, skill tracks, ordered session modules, and attached lesson quizzes.',
                icon: Route,
                accent: 'violet',
                defaultWeight: 'md',
                badge: safeTracks.length,
                metrics: [
                    { label: 'Tracks', value: safeTracks.length },
                    { label: 'Modules', value: totalModulesCount }
                ],
                renderPreview: ({ openCenterTab }) => (
                    <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {safeTracks.slice(0, 4).map(t => (
                                <div key={t.trackId} className={`p-2.5 rounded-xl flex items-center justify-between gap-2 ${previewBoxClass}`}>
                                    <div className="min-w-0">
                                        <div className="text-xs font-black truncate">{t.icon || '🗺️'} {t.title}</div>
                                        <div className="text-[10px] opacity-70 truncate">{t.modules?.length || 0} sessions</div>
                                    </div>
                                    <span className="text-[10px] font-black uppercase opacity-75">{t.category || 'Track'}</span>
                                </div>
                            ))}
                        </div>
                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`px-4 py-2 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewPrimaryBtn}`}
                            >
                                Open Road Builder ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <RoadManager
                        currentUser={currentUser}
                        onNotification={handleNotification}
                    />
                )
            },
            {
                id: 'reviews',
                title: 'Reviews & Grading',
                workspaceClassName: 'flex flex-col',
                shortTitle: 'Reviews',
                category: 'Moderation',
                subtitle: 'Grade open-ended answers, inspect flagged attempts, and send personalized feedback.',
                icon: Check,
                accent: 'teal',
                defaultWeight: 'md',
                badge: reviewsQueue.status === 'error'
                    ? '!'
                    : reviewsQueue.status === 'success'
                        ? pendingReviewsList.length
                        : undefined,
                badgeAlert: reviewsQueue.status === 'error' || pendingReviewsList.length > 0,
                metrics: [
                    {
                        label: 'Pending',
                        value: reviewsQueue.status === 'error'
                            ? tx('Error', 'خطأ')
                            : reviewsQueue.status === 'loading' && reviewsQueue.data === null
                                ? '…'
                                : pendingReviewsList.length
                    },
                    { label: 'Pass Rate', value: formatPercentOrDash(stats.passRate) }
                ],
                renderPreview: ({ openCenterTab }) => (
                    <div className="space-y-2.5">
                        {reviewsQueue.status === 'error' ? (
                            <div className={`p-3 rounded-xl space-y-1 ${previewBoxClass}`}>
                                <div className="text-xs font-black uppercase flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                                    <span>{tx('Could not load pending reviews', 'تعذر تحميل المراجعات المعلقة')}</span>
                                </div>
                                <p className="text-[11px] opacity-80">
                                    {reviewsQueue.error || tx('Retry to check if ungraded submissions are waiting.', 'أعد المحاولة للتحقق من وجود إجابات بانتظار التصحيح.')}
                                </p>
                            </div>
                        ) : reviewsQueue.status === 'loading' && reviewsQueue.data === null ? (
                            <div className={`p-3 rounded-xl flex items-center gap-2 text-xs font-bold ${previewBoxClass}`}>
                                <RefreshCw className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                                <span>{tx('Loading pending reviews…', 'جاري تحميل المراجعات المعلقة…')}</span>
                            </div>
                        ) : pendingReviewsList.length === 0 ? (
                            <div className={`p-3 rounded-xl text-xs font-bold ${previewBoxClass}`}>
                                Zero ungraded submissions waiting right now. Open Center Tab to inspect past graded work.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {pendingReviewsList.slice(0, 4).map((rev, idx) => (
                                    <div key={rev.attemptId || idx} className={`p-2.5 rounded-xl flex items-center justify-between gap-2 ${previewBoxClass}`}>
                                        <div className="min-w-0">
                                            <div className="text-xs font-black truncate">{rev.userName || 'Student'}</div>
                                            <div className="text-[10px] opacity-70 truncate">{rev.quizTitle || 'Submission'}</div>
                                        </div>
                                        <span className="text-xs font-black shrink-0">{rev.percentage ?? 0}%</span>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div className="flex flex-wrap justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => void loadPendingReviews()}
                                disabled={reviewsQueue.status === 'loading'}
                                className={`min-h-10 px-3 py-2 rounded-xl text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${previewSecondaryBtn}`}
                                title={tx('Retry reviews queue', 'تحديث قائمة المراجعات')}
                                aria-label={tx('Retry reviews queue', 'تحديث قائمة المراجعات')}
                            >
                                <RefreshCw className={`w-4 h-4 ${reviewsQueue.status === 'loading' ? 'animate-spin' : ''}`} aria-hidden="true" />
                                {reviewsQueue.status === 'error' && <span>{tx('Retry', 'إعادة')}</span>}
                            </button>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`min-h-10 px-4 py-2 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewPrimaryBtn}`}
                            >
                                Open Grading Desk ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <ReviewManagement
                        currentUser={currentUser}
                        users={users}
                        quizzes={quizzes}
                        pendingReviews={pendingReviewsList}
                        isLoading={reviewsQueue.status === 'loading'}
                        loadError={reviewsQueue.error}
                        onRetry={loadPendingReviews}
                        onRefresh={handleRefresh}
                        onNotification={handleNotification}
                    />
                )
            },
            {
                id: 'live-proctoring',
                title: 'Live Proctoring',
                shortTitle: 'Proctoring',
                category: 'Integrity',
                subtitle: 'Monitor active exam sessions, focus-loss telemetry, and deep per-attempt inspection logs.',
                icon: ShieldAlert,
                accent: 'rose',
                defaultWeight: 'md',
                metrics: [
                    { label: 'Attempts', value: stats.totalAttempts },
                    { label: 'Pass Rate', value: formatPercentOrDash(stats.passRate) }
                ],
                renderPreview: ({ openCenterTab }) => (
                    <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {recentAttempts.map((a, idx) => (
                                <a
                                    key={a.attemptId || idx}
                                    href={`/admin/proctoring/${encodeURIComponent(a.attemptId)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`p-2.5 rounded-xl flex items-center justify-between gap-2 no-underline transition-transform hover:-translate-y-0.5 ${previewBoxClass}`}
                                >
                                    <div className="min-w-0">
                                        <div className="text-xs font-black truncate">{a.userName || 'Student'}</div>
                                        <div className="text-[10px] opacity-70 truncate">{a.quizTitle || 'Quiz'}</div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <span className="text-xs font-black">{a.percentage || 0}%</span>
                                        <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                                    </div>
                                </a>
                            ))}
                        </div>
                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`px-4 py-2 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewPrimaryBtn}`}
                            >
                                Open Live Proctoring ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <LiveProctoringManagement onNotification={handleNotification} />
                )
            },
            {
                id: 'presentations',
                title: 'Presentations & Slides',
                shortTitle: 'Slides',
                category: 'Motion Decks',
                subtitle: 'Upload interactive slide JSON decks, download templates, and link decks to sessions.',
                icon: MonitorPlay,
                accent: 'sky',
                defaultWeight: 'sm',
                inlineAction: {
                    label: 'Slide JSON AI ↗',
                    onClick: () => navigate('/admin/json-studio?type=presentation')
                },
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className={`flex-1 min-w-[200px] p-3 rounded-xl text-xs font-semibold ${previewBoxClass}`}>
                            Generate interactive Motion Slide JSON with AI or manage module-linked decks in the library.
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => navigate('/admin/json-studio?type=presentation')}
                                className={`px-3.5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${previewSecondaryBtn}`}
                            >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Slide AI Studio</span>
                            </button>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewPrimaryBtn}`}
                            >
                                Open Library ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <PresentationLibraryManager
                        currentUser={currentUser}
                        skillTracks={skillTracks}
                        isAdminView={true}
                        onChanged={handleRefresh}
                    />
                )
            },
            {
                id: 'tournaments',
                title: 'Tournaments Arena',
                shortTitle: 'Tournaments',
                category: 'Competitions',
                subtitle: 'Host timed brackets, approve participants, monitor live takers, and reveal podium results.',
                icon: Trophy,
                accent: 'yellow',
                defaultWeight: 'md',
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className={`flex-1 min-w-[200px] p-3 rounded-xl text-xs font-semibold ${previewBoxClass}`}>
                            Create custom or quiz-backed tournaments, invite students, and control result reveals.
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => navigate('/tournaments')}
                                className={`px-3.5 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewSecondaryBtn}`}
                            >
                                Public Arena ↗
                            </button>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewPrimaryBtn}`}
                            >
                                Manage Tournaments ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <TournamentManagement
                        currentUser={currentUser}
                        quizzes={quizzes}
                        onRefresh={handleRefresh}
                        onNotification={handleNotification}
                    />
                )
            },
            {
                id: 'cohort-analytics',
                title: 'Cohort Intelligence',
                shortTitle: 'Cohorts',
                category: 'Analytics',
                subtitle: 'Compare tier mastery, retention velocity, and cohort-wide score distributions.',
                icon: Layers,
                accent: 'lime',
                defaultWeight: 'sm',
                metrics: [
                    { label: 'Avg Score', value: formatPercentOrDash(stats.avgScore) },
                    { label: 'Pass Rate', value: formatPercentOrDash(stats.passRate) }
                ],
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="grid grid-cols-3 gap-2 flex-1 min-w-[220px]">
                            <div className={`p-2.5 rounded-xl text-center ${previewBoxClass}`}>
                                <div className="text-[9px] font-black uppercase opacity-70">Learners</div>
                                <div className="text-base font-black">{stats.totalUsers}</div>
                            </div>
                            <div className={`p-2.5 rounded-xl text-center ${previewBoxClass}`}>
                                <div className="text-[9px] font-black uppercase opacity-70">Avg Score</div>
                                <div className="text-base font-black">{formatPercentOrDash(stats.avgScore)}</div>
                            </div>
                            <div className={`p-2.5 rounded-xl text-center ${previewBoxClass}`}>
                                <div className="text-[9px] font-black uppercase opacity-70">Pass Rate</div>
                                <div className="text-base font-black">{formatPercentOrDash(stats.passRate)}</div>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={openCenterTab}
                            className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewPrimaryBtn}`}
                        >
                            Open Cohort Matrix ⤢
                        </button>
                    </div>
                ),
                renderWorkspace: () => (
                    <CohortAnalyticsManagement onNotification={handleNotification} />
                )
            },
            {
                id: 'question-analytics',
                title: 'Error Diagnostics',
                shortTitle: 'Diagnostics',
                category: 'Analytics',
                subtitle: 'Pinpoint high-failure questions, top misconceptions, and distractor trap rates.',
                icon: AlertTriangle,
                accent: 'peach',
                defaultWeight: 'sm',
                metrics: [{ label: 'Quizzes', value: stats.totalQuizzes }],
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className={`flex-1 min-w-[200px] p-3 rounded-xl text-xs font-semibold ${previewBoxClass}`}>
                            Analyze option-by-option student error distributions across {stats.totalQuizzes} quizzes.
                        </div>
                        <button
                            type="button"
                            onClick={openCenterTab}
                            className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewPrimaryBtn}`}
                        >
                            Inspect Misconceptions ⤢
                        </button>
                    </div>
                ),
                renderWorkspace: () => (
                    <QuestionAnalyticsManagement
                        currentUser={currentUser}
                        quizzes={quizzes}
                        onNotification={handleNotification}
                    />
                )
            },
            {
                id: 'daily',
                title: 'Daily Challenges',
                shortTitle: 'Daily',
                category: 'Retention',
                subtitle: 'Schedule featured daily challenge quizzes, bonus XP multipliers, and streak rewards.',
                icon: Zap,
                accent: 'violet',
                defaultWeight: 'sm',
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className={`flex-1 min-w-[200px] p-3 rounded-xl text-xs font-semibold ${previewBoxClass}`}>
                            Configure daily challenge schedules and streak reward incentives for learners.
                        </div>
                        <button
                            type="button"
                            onClick={openCenterTab}
                            className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewPrimaryBtn}`}
                        >
                            Configure Daily ⤢
                        </button>
                    </div>
                ),
                renderWorkspace: () => (
                    <DailyChallengeManagement
                        currentUser={currentUser}
                        quizzes={quizzes}
                        onNotification={handleNotification}
                    />
                )
            },
            {
                id: 'badges',
                title: 'Badges & Trees',
                shortTitle: 'Badges',
                category: 'Gamification',
                subtitle: 'Design achievement badges, rarity tiers, unlock rules, and progression trees.',
                icon: Award,
                accent: 'teal',
                defaultWeight: 'sm',
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className={`flex-1 min-w-[200px] p-3 rounded-xl text-xs font-semibold ${previewBoxClass}`}>
                            Manage custom achievement badges and milestone reward trees across all tracks.
                        </div>
                        <button
                            type="button"
                            onClick={openCenterTab}
                            className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${previewPrimaryBtn}`}
                        >
                            Open Badge Studio ⤢
                        </button>
                    </div>
                ),
                renderWorkspace: () => (
                    <BadgeManagement
                        adminId={currentUser.userId}
                        onNotification={handleNotification}
                    />
                )
            }
        ];
    }, [
        users,
        quizzes,
        attempts,
        skillTracks,
        stats,
        formatPercentOrDash,
        quickUserQuery,
        quickQuizQuery,
        trackRequestsQueue,
        pendingTrackRequestsCount,
        reviewsQueue,
        pendingReviewsList,
        currentUser,
        isBento,
        previewBoxClass,
        previewInputClass,
        previewPrimaryBtn,
        previewSecondaryBtn,
        handleRefresh,
        handleNotification,
        loadPendingReviews,
        loadPendingTrackRequests,
        navigate,
        tx
    ]);

    const mosaicHeroStrip = (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 px-3 pt-3 sm:px-0 sm:pt-0">
            {[
                { label: tx('Total Users', 'إجمالي المستخدمين'), value: stats.totalUsers, icon: Users, bentoBg: 'bg-[#93c5fd]', noirAccent: 'text-[#93c5fd]' },
                { label: tx('Quiz Bank', 'بنك الاختبارات'), value: stats.totalQuizzes, icon: BookOpen, bentoBg: 'bg-[#bef264]', noirAccent: 'text-[#bef264]' },
                { label: tx('Attempts', 'المحاولات'), value: stats.totalAttempts, icon: Activity, bentoBg: 'bg-[#fdba74]', noirAccent: 'text-[#fdba74]' },
                { label: tx('Avg Mastery', 'متوسط الإتقان'), value: formatPercentOrDash(stats.avgScore), icon: Trophy, bentoBg: 'bg-[#fde047]', noirAccent: 'text-[#fde047]' }
            ].map((stat, idx) => {
                const Icon = stat.icon;
                return (
                    <div
                        key={idx}
                        className={`px-3 sm:px-4 py-2.5 sm:py-3 rounded-2xl flex items-center justify-between gap-2 sm:gap-3 ${
                            isBento
                                ? 'bg-white text-black border-[2.5px] border-black shadow-[4px_4px_0px_#000]'
                                : 'bg-[#141210] text-[#f5f3ec] border-[1.5px] border-[#2b2722] shadow-[0_4px_0_#050504]'
                        }`}
                    >
                        <div className="min-w-0">
                            <div className={`text-[10px] font-black uppercase leading-snug sm:tracking-wider break-words ${
                                isBento ? `text-slate-700 ${isArabic ? '' : 'font-mono'}` : 'text-[#a8a29e]'
                            }`}>
                                {stat.label}
                            </div>
                            <div className={`text-xl sm:text-2xl font-black leading-tight mt-0.5 ${
                                isBento ? `text-black ${isArabic ? '' : 'font-mono'}` : 'text-[#f5f3ec]'
                            }`}>
                                {stat.value}
                            </div>
                        </div>
                        <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isBento
                                ? `${stat.bentoBg} text-black border-2 border-black shadow-[2px_2px_0px_#000]`
                                : `bg-[#1c1917] ${stat.noirAccent} border border-[#2f2a24]`
                        }`}>
                            <Icon className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.3]" aria-hidden="true" />
                        </div>
                    </div>
                );
            })}
        </div>
    );

    return (
        <div className={`admin-dashboard flex flex-col h-dvh font-sans overflow-hidden relative selection:bg-teal-500/30 ${
            isBento ? 'bg-transparent text-black' : 'bg-gray-50 dark:bg-[#0a0908]'
        }`}>
            <AmbientBackground />

            {/* Top Admin Header */}
            <div data-snake-wall="top" className={`z-40 sticky top-0 pt-safe pl-safe pr-safe transition-colors ${
                isBento
                    ? 'bg-white border-b-2 border-black shadow-[0_2px_0px_#000]'
                    : 'bg-white/95 dark:bg-[#11100e] backdrop-blur-2xl dark:backdrop-blur-none border-b border-gray-200/80 dark:border-[#2b2722] shadow-sm dark:shadow-[0_4px_0_#050504]'
            }`}>
                <div className="w-full max-w-[1720px] mx-auto px-3.5 sm:px-6 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
                        <button
                            type="button"
                            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                            className={`md:hidden p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
                                isBento
                                    ? 'bg-white text-black border-2 border-black shadow-[2px_2px_0px_#000] hover:bg-gray-50'
                                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10'
                            }`}
                            aria-label="Toggle menu"
                        >
                            <Menu className="w-5 h-5" />
                        </button>

                        <button
                            type="button"
                            onClick={() => setSelectedTab('main')}
                            className="flex items-center gap-2.5 group text-left cursor-pointer min-w-0"
                            title="Return to admin dashboard"
                        >
                            <div className={`p-2 sm:p-2.5 rounded-xl text-white transition-all shrink-0 ${
                                isBento
                                    ? 'bg-[#0d9488] border-2 border-black shadow-[2px_2px_0px_#000] group-hover:-translate-x-0.5 group-hover:-translate-y-0.5'
                                    : 'bg-indigo-600 dark:bg-[#bef264] dark:text-[#0a0908] shadow-md group-hover:scale-105'
                            }`}>
                                {theme==="campus"?<CampusRobin/>:<Trophy className="w-4 h-4 sm:w-5 sm:h-5" />}
                            </div>
                            <div className="min-w-0">
                                <h1 className="text-base sm:text-lg font-black tracking-tight truncate">
                                    <span className="hidden sm:inline text-gray-900 dark:text-white">Admin </span>
                                    <span className={isBento ? 'text-black font-mono' : 'text-indigo-600 dark:text-[#bef264]'}>
                                        Command Studio
                                    </span>
                                </h1>
                                <div className={`text-[10px] font-bold uppercase tracking-wider truncate ${
                                    isBento ? 'text-black/60 font-mono' : 'text-gray-500 dark:text-gray-400'
                                }`}>
                                    {currentTabTitle}
                                </div>
                            </div>
                        </button>
                    </div>

                    {/* Right Header Actions */}
                    <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => navigate('/admin/json-studio')}
                            className={`hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer transition-all ${
                                isBento
                                    ? 'bg-[#fde047] hover:bg-[#facc15] text-black border-2 border-black shadow-[2px_2px_0px_#000] font-mono'
                                    : 'bg-[#1a1714] hover:bg-[#24201c] text-[#fde047] border border-[#fde047]/35'
                            }`}
                        >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>AI JSON Studio</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>

                        <NotificationCenter currentUser={currentUser} />

                        <div
                            onClick={() => setIsSettingsDropdownOpen(prev => !prev)}
                            className={`hidden lg:flex items-center gap-2 pl-2 border-l cursor-pointer select-none hover:opacity-80 transition-opacity ${
                                isBento ? 'border-black/20' : 'border-gray-200 dark:border-white/10'
                            }`}
                            title="Admin Menu & Settings"
                        >
                            <div className="text-right">
                                <div className={`text-xs font-bold leading-tight truncate max-w-[120px] ${
                                    isBento ? 'text-black font-mono' : 'text-gray-900 dark:text-white'
                                }`}>
                                    {currentUser?.name || currentUser?.userId || 'Admin'}
                                </div>
                                <div className={`text-[10px] font-black tracking-wider uppercase ${
                                    isBento ? 'text-black/60 font-mono' : 'text-indigo-600 dark:text-[#fde047]'
                                }`}>
                                    Administrator
                                </div>
                            </div>
                        </div>

                        <span className="relative hidden sm:inline-block">
                        <BuddyAvatarBadge />
                        <button
                            type="button"
                            onClick={() => setIsSettingsDropdownOpen(prev => !prev)}
                            aria-label="Admin Settings & Menu"
                            title="Admin Settings & Menu"
                            className={`hidden sm:block w-8 h-8 sm:w-9 sm:h-9 rounded-xl transition-all cursor-pointer overflow-hidden ${
                                isBento
                                    ? 'bg-white border-2 border-black shadow-[2px_2px_0px_#000] hover:shadow-[3px_3px_0px_#000]'
                                    : 'bg-teal-500 p-0.5 shadow-md shadow-teal-500/20 hover:scale-105'
                            }`}
                        >
                            <div className={`w-full h-full rounded-[9px] flex items-center justify-center overflow-hidden ${
                                isBento ? 'bg-[#fde047]' : 'bg-white dark:bg-[#0a0908]'
                            }`}>
                                {currentUser?.avatar ? (
                                    <Avatar config={currentUser.avatar} size="sm" className="w-full h-full" />
                                ) : (
                                    <span className={`font-bold text-xs ${
                                        isBento ? 'text-black font-mono' : 'text-teal-600 dark:text-teal-400'
                                    }`}>
                                        {(currentUser?.name || currentUser?.userId || 'A').charAt(0)}
                                    </span>
                                )}
                            </div>
                        </button>
                        </span>

                        {/* Settings Dropdown */}
                        <div className="relative" ref={settingsDropdownRef}>
                            <button
                                type="button"
                                onClick={() => setIsSettingsDropdownOpen(prev => !prev)}
                                aria-expanded={isSettingsDropdownOpen}
                                aria-haspopup="true"
                                className={`flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-2 rounded-xl transition-all cursor-pointer ${
                                    isBento
                                        ? isSettingsDropdownOpen
                                            ? 'bg-[#bef264] text-black border-2 border-black shadow-[3px_3px_0px_#000] translate-x-0.5 translate-y-0.5'
                                            : 'bg-white text-black border-2 border-black shadow-[2px_2px_0px_#000] hover:shadow-[3px_3px_0px_#000] hover:-translate-x-0.5 hover:-translate-y-0.5'
                                        : isSettingsDropdownOpen
                                            ? 'bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/30 shadow-sm'
                                            : 'text-gray-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-500/10 hover:scale-105 active:scale-95'
                                }`}
                                title="Admin Settings & Menu"
                                aria-label="Admin Settings & Menu"
                            >
                                <Settings className={`w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-300 ${isSettingsDropdownOpen ? 'rotate-90 text-teal-600 dark:text-teal-400' : ''}`} />
                                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 hidden sm:block ${isSettingsDropdownOpen ? 'rotate-180' : ''}`} />
                            </button>

                            {isSettingsDropdownOpen && (
                                <div
                                    className={`absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] sm:w-88 rounded-2xl z-50 p-2.5 shadow-2xl animate-in fade-in zoom-in-95 duration-150 origin-top-right ${
                                        isBento
                                            ? 'bg-white border-[3px] border-black shadow-[6px_6px_0px_#000] text-black'
                                            : 'bg-white/95 dark:bg-[#141210]/95 backdrop-blur-xl border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white shadow-teal-500/10'
                                    }`}
                                >
                                    <div className={`p-3 rounded-xl mb-2 flex items-center gap-3 ${
                                        isBento
                                            ? 'bg-[#fde047] border-2 border-black shadow-[2px_2px_0px_#000]'
                                            : 'bg-teal-500/10 border border-teal-500/15'
                                    }`}>
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 overflow-hidden ${
                                            isBento ? 'bg-white border-2 border-black text-black' : 'bg-teal-600 text-white shadow-md'
                                        }`}>
                                            {currentUser?.avatar ? (
                                                <Avatar config={currentUser.avatar} size="sm" className="w-full h-full" />
                                            ) : (
                                                (currentUser?.name || currentUser?.userId || 'A').charAt(0).toUpperCase()
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <span className={`text-sm font-black truncate block ${isBento ? 'font-mono text-black' : 'text-gray-900 dark:text-white'}`}>
                                                {currentUser?.name || currentUser?.userId || 'Admin'}
                                            </span>
                                            <div className="flex items-center gap-1.5 mt-0.5">
                                                <span className={`text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                                    isBento ? 'bg-black text-[#bef264] font-mono text-[9px]' : 'bg-teal-500/20 text-teal-600 dark:text-teal-300 font-bold'
                                                }`}>
                                                    Administrator
                                                </span>
                                                {currentUser?.email && (
                                                    <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate max-w-[130px]">
                                                        {currentUser.email}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="mb-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsSettingsDropdownOpen(false);
                                                navigate('/');
                                            }}
                                            className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl transition-all cursor-pointer group text-left ${
                                                isBento
                                                    ? 'bg-[#bef264] text-black border-2 border-black shadow-[2px_2px_0px_#000] hover:shadow-[3px_3px_0px_#000] font-mono'
                                                    : 'bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-500/20'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className={`p-1.5 rounded-lg shrink-0 ${
                                                    isBento ? 'bg-white border border-black' : 'bg-teal-500/20 text-teal-600 dark:text-teal-400'
                                                }`}>
                                                    <Home className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-xs font-black tracking-tight">Student View</div>
                                                    <div className={`text-[10px] truncate ${isBento ? 'text-black/70' : 'text-gray-500 dark:text-gray-400'}`}>
                                                        Exit admin &amp; return to student home
                                                    </div>
                                                </div>
                                            </div>
                                            <ArrowRight className="w-4 h-4 shrink-0" />
                                        </button>
                                    </div>

                                    <div className="space-y-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsSettingsDropdownOpen(false);
                                                setIsSettingsOpen(true);
                                            }}
                                            className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-xl transition-all cursor-pointer text-left ${
                                                isBento
                                                    ? 'bg-white hover:bg-[#bae6fd] text-black border-2 border-black font-mono'
                                                    : 'hover:bg-gray-100 dark:hover:bg-white/5 text-gray-700 dark:text-gray-200'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className={`p-1.5 rounded-lg shrink-0 ${
                                                    isBento ? 'bg-[#bae6fd] border border-black' : 'bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300'
                                                }`}>
                                                    <Sliders className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-xs font-bold leading-tight">Platform Configuration</div>
                                                    <div className={`text-[10px] truncate ${isBento ? 'text-black/60' : 'text-gray-400'}`}>
                                                        Quiz limits, API, &amp; platform settings
                                                    </div>
                                                </div>
                                            </div>
                                            <ArrowRight className="w-3.5 h-3.5 opacity-40 shrink-0" />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsSettingsDropdownOpen(false);
                                                openThemeModal();
                                            }}
                                            className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-xl transition-all cursor-pointer text-left ${
                                                isBento
                                                    ? 'bg-white hover:bg-[#fde047] text-black border-2 border-black font-mono'
                                                    : 'hover:bg-gray-100 dark:hover:bg-[#f5f3ec]/8 text-gray-700 dark:text-[#f5f3ec]'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className={`p-1.5 rounded-lg shrink-0 ${
                                                    isBento
                                                        ? 'bg-[#fed7aa] border border-black text-black'
                                                        : 'bg-indigo-500/10 dark:bg-[#fde047]/14 text-indigo-600 dark:text-[#fde047]'
                                                }`}>
                                                    <Palette className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-xs font-bold leading-tight flex items-center gap-1.5">
                                                        <span>Change Theme</span>
                                                        <span className={`text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wider font-black ${
                                                            isBento
                                                                ? 'bg-[#fde047] text-black border border-black'
                                                                : 'bg-slate-200/80 dark:bg-[#bef264]/16 text-slate-700 dark:text-[#bef264]'
                                                        }`}>
                                                            {currentThemeLabel}
                                                        </span>
                                                    </div>
                                                    <div className={`text-[10px] truncate ${isBento ? 'text-black/60' : 'text-gray-400 dark:text-[#a8a29e]'}`}>
                                                        Choose Night Campus, Noir Studio or Bento
                                                    </div>
                                                </div>
                                            </div>
                                            <ArrowRight className="w-3.5 h-3.5 opacity-40 shrink-0" />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsSettingsDropdownOpen(false);
                                                setIsLogoutConfirmOpen(true);
                                            }}
                                            className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-xl transition-all cursor-pointer text-left ${
                                                isBento
                                                    ? 'bg-white hover:bg-[#fecdd3] text-red-600 border-2 border-black font-mono'
                                                    : 'hover:bg-red-50 dark:hover:bg-red-500/10 text-red-600 dark:text-red-400'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className={`p-1.5 rounded-lg shrink-0 ${
                                                    isBento ? 'bg-[#fecdd3] text-black border border-black' : 'bg-red-500/10 text-red-500'
                                                }`}>
                                                    <LogOut className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-xs font-bold leading-tight">Log Out of Admin</div>
                                                    <div className={`text-[10px] truncate ${isBento ? 'text-black/60' : 'text-red-400/80'}`}>
                                                        Terminate administrative session
                                                    </div>
                                                </div>
                                            </div>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Mobile Navigation Drawer (< md) */}
            {isSidebarOpen && (
                <>
                    <div
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[90] md:hidden animate-in fade-in duration-200"
                        onClick={() => setIsSidebarOpen(false)}
                    />
                    <aside
                        className={`fixed inset-y-0 left-0 z-[100] w-72 max-w-[85vw] md:hidden flex flex-col overflow-hidden ${
                            isBento
                                ? 'bg-white border-r-[3px] border-black shadow-[6px_6px_0px_#000]'
                                : 'bg-[#11100e] border-r border-[#2b2722]'
                        }`}
                    >
                        <div className={`px-4 pb-3.5 pt-[max(1rem,env(safe-area-inset-top,0px))] flex items-center justify-between border-b ${
                            isBento ? 'border-black bg-[#fde047]' : 'border-[#2b2722]'
                        }`}>
                            <span className="font-black text-sm uppercase tracking-wider">Admin Modules</span>
                            <button
                                type="button"
                                onClick={() => setIsSidebarOpen(false)}
                                className="p-1.5 rounded-lg cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] space-y-4">
                            {navItems.map((group, idx) => (
                                <div key={idx} className="space-y-1">
                                    <div className="px-2 text-[10px] font-black uppercase tracking-widest opacity-60">
                                        {group.title}
                                    </div>
                                    {group.items.map(item => {
                                        const Icon = item.icon;
                                        const isActive = selectedTab === item.id;
                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedTab(item.id);
                                                    setIsSidebarOpen(false);
                                                }}
                                                className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-xs font-black uppercase cursor-pointer ${
                                                    isActive
                                                        ? isBento
                                                            ? 'bg-[#bef264] text-black border-2 border-black'
                                                            : 'bg-teal-600 text-white'
                                                        : 'hover:bg-black/5 dark:hover:bg-white/5'
                                                }`}
                                            >
                                                <span className="flex items-center gap-2.5">
                                                    <Icon className="w-4 h-4" />
                                                    <span>{item.label}</span>
                                                </span>
                                                {item.badge !== undefined && item.badge !== 0 && item.badge !== '0' ? (
                                                    <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-rose-500 text-white">
                                                        {item.badge}
                                                    </span>
                                                ) : null}
                                            </button>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </aside>
                </>
            )}

            {/* Main Spatial Bento Stage */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar relative z-10 pb-safe">
                {notification && (
                    <div className={`fixed top-[calc(4rem+env(safe-area-inset-top,0px))] right-4 z-50 max-w-[calc(100vw-2rem)] px-4 sm:px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-in slide-in-from-right duration-300 border ${
                        isBento
                            ? 'bg-white border-2 border-black shadow-[4px_4px_0px_#000] text-black font-mono font-bold'
                            : notification.type === 'success'
                                ? 'bg-emerald-500/95 border-emerald-400/50 text-white'
                                : notification.type === 'warning'
                                    ? 'bg-amber-500/95 border-amber-400/50 text-white'
                                    : 'bg-red-500/95 border-red-400/50 text-white'
                    }`}>
                        <Check className="w-4 h-4 shrink-0" />
                        <span className="font-bold text-xs sm:text-sm">{notification.message}</span>
                    </div>
                )}

                <div className="w-full max-w-[1720px] mx-auto px-0 sm:px-6 pt-0 pb-4 sm:py-5 min-h-full flex flex-col">
                    <AdaptiveBentoWorkspace
                        scope="admin"
                        userId={currentUser.userId}
                        isBento={isBento}
                        modules={bentoModules}
                        activeModuleId={selectedTab === 'main' ? null : selectedTab}
                        onActiveModuleChange={(nextId) => setSelectedTab((nextId as AdminTab | null) ?? 'main')}
                        mosaicHeaderSlot={mosaicHeroStrip}
                        showInternalSlimRail={true}
                        slimRailHeaderSlot={
                            <button
                                type="button"
                                onClick={() => navigate('/')}
                                title="Switch to Student View"
                                className={`w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer transition-all ${
                                    isBento
                                        ? 'bg-[#bef264] hover:bg-[#a3e635] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                        : 'bg-[#bef264] text-[#0a0908]'
                                }`}
                            >
                                <Home className="w-4.5 h-4.5 stroke-[2.3]" />
                            </button>
                        }
                        slimRailFooterSlot={
                            <>
                                <button
                                    type="button"
                                    onClick={() => setIsSettingsOpen(true)}
                                    title="Platform Configuration"
                                    className={`w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer ${
                                        isBento
                                            ? 'bg-white hover:bg-[#bae6fd] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                            : 'bg-[#1c1917] hover:bg-[#26221e] text-[#d6d0c7] border border-[#2f2a24]'
                                    }`}
                                >
                                    <Sliders className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => openThemeModal()}
                                    title={`Change Theme (${currentThemeLabel})`}
                                    className={`w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer ${
                                        isBento
                                            ? 'bg-[#fed7aa] hover:bg-[#fdba74] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                            : 'bg-[#1c1917] hover:bg-[#26221e] text-[#fde047] border border-[#2f2a24]'
                                    }`}
                                >
                                    <Palette className="w-4 h-4" />
                                </button>
                            </>
                        }
                    />
                </div>
            </div>

            {isSettingsOpen && (
                <AdminSettings
                    adminEmail={currentUser.email}
                    onClose={() => setIsSettingsOpen(false)}
                />
            )}

            {isLogoutConfirmOpen && (
                <div
                    className="app-dialog-overlay fixed inset-0 bg-black/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4 animate-in fade-in duration-200"
                    onClick={() => setIsLogoutConfirmOpen(false)}
                >
                    <div
                        className={`app-dialog-panel app-dialog-panel--padded rounded-2xl p-6 max-w-sm w-full animate-in zoom-in-95 duration-200 ${
                            isBento
                                ? 'bg-white text-black border-[3px] border-black shadow-[6px_6px_0px_#000]'
                                : 'bg-[#141210] text-[#f5f3ec] border-[1.5px] border-[#2e2924] shadow-[0_8px_0_#050504]'
                        }`}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center gap-3.5 mb-4">
                            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                                isBento
                                    ? 'bg-[#fecdd3] text-black border-2 border-black shadow-[1.5px_1.5px_0px_#000]'
                                    : 'bg-[#fb7185]/15 text-[#fb7185] border border-[#fb7185]/35'
                            }`}>
                                <ShieldAlert className="w-6 h-6" />
                            </div>
                            <div>
                                <h3 className={`font-black text-base ${isBento ? 'text-black font-mono' : 'text-[#f5f3ec]'}`}>Log Out of Admin?</h3>
                                <p className={`text-xs ${isBento ? 'text-gray-600 font-mono' : 'text-[#a8a29e]'}`}>End your administrator session</p>
                            </div>
                        </div>

                        <p className={`text-xs mb-6 leading-relaxed ${isBento ? 'text-gray-700 font-mono' : 'text-[#d6d0c7]'}`}>
                            Are you sure you want to log out? You will be redirected to the sign-in screen and will need administrator credentials to access this dashboard again.
                        </p>

                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setIsLogoutConfirmOpen(false)}
                                className={`flex-1 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all cursor-pointer ${
                                    isBento
                                        ? 'bg-white hover:bg-gray-100 text-black border-2 border-black shadow-[2px_2px_0px_#000] font-mono'
                                        : 'bg-[#1c1917] text-[#d6d0c7] border border-[#2e2924] hover:bg-[#24201c]'
                                }`}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setIsLogoutConfirmOpen(false);
                                    onLogout();
                                }}
                                className={`flex-1 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all cursor-pointer ${
                                    isBento
                                        ? 'bg-[#fecdd3] hover:bg-[#fda4af] text-black border-2 border-black shadow-[2px_2px_0px_#000] font-mono'
                                        : 'bg-[#fb7185] hover:bg-[#fda4af] text-[#0a0908] shadow-[0_3px_0_#050504]'
                                }`}
                            >
                                Yes, Log Out
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminDashboard;


