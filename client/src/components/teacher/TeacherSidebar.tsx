import CampusRobin from '../CampusRobin'
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    LayoutDashboard,
    GraduationCap,
    Compass,
    MonitorPlay,
    BookOpen,
    BarChart3,
    Sparkles,
    Users,
    MessageCircle,
    FileCode,
    Gamepad2,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    Menu,
    X,
    Award,
    User,
    LogOut,
    ArrowLeft,
    MessageSquare,
    Palette,
    FolderKanban,
    type LucideIcon
} from 'lucide-react';
import type { UserData, ClassSummary, Clan } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import NotificationCenter from '../NotificationCenter';
import Avatar from '../Avatar';
import { BuddyAvatar } from '../buddy/BuddyAvatar';
import DemoRoleSwitchButton from '../DemoRoleSwitchButton';
import type { TeacherSectionId, TeacherThemeStyles } from './teacherTheme';

interface NavItemConfig {
    id: string;
    label: string;
    icon: LucideIcon;
    section?: TeacherSectionId;
    sections?: TeacherSectionId[];
    route?: string;
    badge?: string | number;
    badgeAlert?: boolean;
}

interface NavGroup {
    id: string;
    label: string;
    items: NavItemConfig[];
}

interface TeacherSidebarProps {
    user: UserData;
    styles: TeacherThemeStyles;
    activeSection: TeacherSectionId;
    onSelectSection: (section: TeacherSectionId) => void;
    myClasses: ClassSummary[];
    selectedClassId: string;
    activeClan: Clan | null;
    onSelectClass: (clanId: string) => void;
    collapsed: boolean;
    onToggleCollapse: () => void;
    mobileOpen: boolean;
    onSetMobileOpen: (open: boolean) => void;
}

const DASHBOARD_PATHS = new Set(['/', '/dashboard', '/teacher']);

const ROUTE_TITLES: { prefix: string; label: string; arLabel: string; icon: LucideIcon }[] = [
    { prefix: '/live-arena', label: 'Live Arena', arLabel: 'الساحة المباشرة', icon: Gamepad2 },
    { prefix: '/classroom', label: 'Live Arena', arLabel: 'الساحة المباشرة', icon: Gamepad2 },
    { prefix: '/leaderboard', label: 'Rankings', arLabel: 'المتصدرين', icon: Award },
    { prefix: '/social', label: 'Social Hub', arLabel: 'السوشيال', icon: Users },
    { prefix: '/profile', label: 'Profile', arLabel: 'الملف الشخصي', icon: User },
    { prefix: '/tracks', label: 'Skill Tracks', arLabel: 'المسارات', icon: Compass },
    { prefix: '/quizzes', label: 'Quiz Bank', arLabel: 'بنك الكويزات', icon: BookOpen },
    { prefix: '/classes', label: 'Classes', arLabel: 'الفصول', icon: GraduationCap },
    { prefix: '/clans', label: 'Classes', arLabel: 'الفصول', icon: GraduationCap }
];

const SECTION_TITLES: Record<TeacherSectionId, { en: string; ar: string; icon: LucideIcon }> = {
    overview: { en: 'Overview', ar: 'نظرة عامة', icon: LayoutDashboard },
    my_classes: { en: 'My Classes', ar: 'فصولي', icon: GraduationCap },
    board_studio: { en: 'Teaching Board', ar: 'سبورة الشرح', icon: MonitorPlay },
    sessions: { en: 'Sessions', ar: 'الحصص', icon: Compass },
    students: { en: 'Students', ar: 'الطلاب', icon: Users },
    chat: { en: 'Class Chat', ar: 'محادثة الفصل', icon: MessageCircle },
    analytics: { en: 'Analytics', ar: 'التحليلات', icon: BarChart3 },
    ai_studio: { en: 'AI Studio', ar: 'استوديو الذكاء', icon: Sparkles },
    presentations: { en: 'Slides', ar: 'العروض', icon: FileCode },
    library: { en: 'Quiz Library', ar: 'مكتبة الكويزات', icon: BookOpen }
};

export const TeacherSidebar: React.FC<TeacherSidebarProps> = ({
    user,
    styles,
    activeSection,
    onSelectSection,
    myClasses,
    selectedClassId,
    activeClan,
    onSelectClass,
    collapsed,
    onToggleCollapse,
    mobileOpen,
    onSetMobileOpen
}) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { logout } = useAuth();
    const { openThemeModal } = useTheme();
    const { isOpen: isChatOpen, openChat, closeChat, openBuddyChat, unreadCount: chatUnreadCount } = useChat();
    const { tx } = useLanguage();

    const [buddyOpen, setBuddyOpen] = useState(false);
    const buddyRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!buddyOpen && !mobileOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setBuddyOpen(false);
                onSetMobileOpen(false);
            }
        };
        const onPointerDown = (e: MouseEvent) => {
            if (buddyOpen && buddyRef.current && !buddyRef.current.contains(e.target as Node)) {
                setBuddyOpen(false);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        document.addEventListener('mousedown', onPointerDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('mousedown', onPointerDown);
        };
    }, [buddyOpen, mobileOpen, onSetMobileOpen]);

    const normalizedPath = location.pathname.replace(/\/+$/, '') || '/';
    const isOnDashboard = DASHBOARD_PATHS.has(normalizedPath);
    const isOnProfile = normalizedPath === '/profile';

    const selectedSummary = myClasses.find(c => c.clanId === selectedClassId) || myClasses[0];
    const pendingRequestsCount = activeClan?.clanId === selectedClassId
        ? (activeClan.activeJoinRequests?.length || 0)
        : 0;

    const navGroups: NavGroup[] = [
        {
            id: 'workspace',
            label: tx('Workspace', 'مساحة العمل'),
            items: [
                {
                    id: 'teaching_hub',
                    section: 'overview',
                    sections: ['overview', 'my_classes', 'board_studio', 'sessions'],
                    label: tx('Teaching Hub', 'مركز التدريس'),
                    icon: LayoutDashboard,
                    badge: myClasses.length > 0 ? myClasses.length : undefined
                }
            ]
        },
        {
            id: 'class_tools',
            label: tx('Class Tools', 'أدوات الفصل'),
            items: [
                {
                    id: 'students',
                    section: 'students',
                    label: tx('Students', 'الطلاب'),
                    icon: Users,
                    badge: pendingRequestsCount > 0 ? `+${pendingRequestsCount}` : undefined,
                    badgeAlert: pendingRequestsCount > 0
                },
                {
                    id: 'chat',
                    section: 'chat',
                    label: tx('Class Chat', 'محادثة الفصل'),
                    icon: MessageCircle
                },
                {
                    id: 'analytics',
                    section: 'analytics',
                    label: tx('Analytics', 'التحليلات'),
                    icon: BarChart3
                },
                {
                    id: 'materials_hub',
                    section: 'presentations',
                    sections: ['ai_studio', 'presentations', 'library'],
                    label: tx('Materials', 'المحتوى'),
                    icon: FolderKanban
                }
            ]
        },
        {
            id: 'platform',
            label: tx('Platform', 'المنصة'),
            items: [
                {
                    id: 'live-arena',
                    route: '/live-arena',
                    label: tx('Live Arena', 'الساحة المباشرة'),
                    icon: Gamepad2
                },
                {
                    id: 'leaderboard',
                    route: '/leaderboard',
                    label: tx('Rankings', 'المتصدرين'),
                    icon: Award
                },
                {
                    id: 'social',
                    route: '/social',
                    label: tx('Social Hub', 'السوشيال'),
                    icon: Users
                }
            ]
        }
    ];

    const isItemActive = (item: NavItemConfig) => {
        if (item.sections) {
            return isOnDashboard && item.sections.includes(activeSection);
        }
        if (item.section) {
            return isOnDashboard && activeSection === item.section;
        }
        if (item.route) {
            return normalizedPath === item.route || normalizedPath.startsWith(`${item.route}/`);
        }
        return false;
    };

    const handleItemClick = (item: NavItemConfig) => {
        if (item.sections && isOnDashboard && item.sections.includes(activeSection)) {
            onSetMobileOpen(false);
            return;
        }
        if (item.section) {
            onSelectSection(item.section);
        } else if (item.route) {
            navigate(item.route);
        }
        onSetMobileOpen(false);
    };

    const handleLogout = () => {
        onSetMobileOpen(false);
        logout();
        navigate('/login', { replace: true });
    };

    const matchedRoute = ROUTE_TITLES.find(r => normalizedPath.startsWith(r.prefix));
    const currentSectionMeta = SECTION_TITLES[activeSection] || SECTION_TITLES.overview;
    const MobileHeaderIcon = isOnDashboard ? currentSectionMeta.icon : (matchedRoute?.icon || LayoutDashboard);
    const mobileHeaderLabel = isOnDashboard
        ? tx(currentSectionMeta.en, currentSectionMeta.ar)
        : matchedRoute
            ? tx(matchedRoute.label, matchedRoute.arLabel)
            : tx('Teacher Studio', 'استوديو المدرس');

    const renderSidebarInner = (isMobileDrawer: boolean) => {
        const compact = !isMobileDrawer && collapsed;

        return (
            <div className="flex flex-col h-full min-h-0 select-none">
                {/* Top Brand + Collapse / Close */}
                <div className={`p-3 flex items-center ${compact ? 'flex-col gap-2' : 'justify-between gap-2'} border-b ${styles.divider}`}>
                    <button
                        type="button"
                        onClick={() => {
                            onSelectSection('overview');
                            onSetMobileOpen(false);
                        }}
                        className={`flex items-center gap-2.5 min-w-0 cursor-pointer text-start ${compact ? 'justify-center' : ''}`}
                        title={tx('Teacher Studio', 'استوديو المدرس')}
                    >
                        <div className="shrink-0">
                            {styles.theme==="campus"?<CampusRobin/>:<Avatar config={user.avatar} size="sm" className="w-9 h-9" />}
                        </div>
                        {!compact && (
                            <div className="min-w-0">
                                <div className="text-xs font-black tracking-tight truncate">{user.name}</div>
                                <div className={`text-[10px] font-bold uppercase tracking-wider truncate ${styles.mutedText}`}>
                                    {tx('Teacher Studio', 'استوديو المدرس')}
                                </div>
                            </div>
                        )}
                    </button>

                    {isMobileDrawer ? (
                        <button
                            type="button"
                            onClick={() => onSetMobileOpen(false)}
                            aria-label={tx('Close menu', 'إغلاق القائمة')}
                            className={`min-h-10 min-w-10 rounded-xl inline-flex items-center justify-center cursor-pointer ${styles.secondaryBtn}`}
                        >
                            <X className="w-4 h-4" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onToggleCollapse}
                            title={compact ? tx('Expand sidebar', 'توسيع القائمة') : tx('Collapse sidebar', 'تصغير القائمة')}
                            aria-label={compact ? tx('Expand sidebar', 'توسيع القائمة') : tx('Collapse sidebar', 'تصغير القائمة')}
                            className={`w-8 h-8 rounded-xl inline-flex items-center justify-center cursor-pointer shrink-0 ${styles.secondaryBtn}`}
                        >
                            {compact ? (
                                <ChevronRight className="w-4 h-4 rtl-flip" />
                            ) : (
                                <ChevronLeft className="w-4 h-4 rtl-flip" />
                            )}
                        </button>
                    )}
                </div>

                {/* Active Class Selector (Minimal 1-click switcher) */}
                {!compact && myClasses.length > 0 && (
                    <div className={`px-3 py-2.5 border-b ${styles.divider}`}>
                        <label className={`block text-[10px] font-black uppercase tracking-wider mb-1 ${styles.mutedText}`}>
                            {tx('Active Class', 'الفصل النشط')}
                        </label>
                        <div className="relative flex items-center">
                            <GraduationCap className="pointer-events-none absolute start-2.5 w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                            <select
                                value={selectedClassId}
                                onChange={(e) => onSelectClass(e.target.value)}
                                aria-label={tx('Select active class', 'اختيار الفصل النشط')}
                                className={`min-h-9 w-full appearance-none truncate rounded-xl py-1.5 ps-8 pe-7 text-xs font-black cursor-pointer ${styles.select}`}
                            >
                                {myClasses.map(c => (
                                    <option key={c.clanId} value={c.clanId}>
                                        [{c.tag}] {c.name}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="pointer-events-none absolute end-2.5 w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                        </div>
                    </div>
                )}

                {/* Navigation Groups */}
                <nav
                    aria-label={tx('Teacher navigation', 'قائمة المدرس')}
                    className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2.5 space-y-4"
                >
                    {navGroups.map(group => (
                        <div key={group.id} className="space-y-1">
                            {!compact && (
                                <div className={`px-2.5 pb-0.5 text-[10px] font-black uppercase tracking-wider opacity-65 ${styles.mutedText}`}>
                                    {group.label}
                                </div>
                            )}
                            {group.items.map(item => {
                                const Icon = item.icon;
                                const active = isItemActive(item);
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => handleItemClick(item)}
                                        title={compact ? item.label : undefined}
                                        aria-current={active ? 'page' : undefined}
                                        className={`w-full min-h-10 px-2.5 py-2 rounded-xl text-xs flex items-center ${
                                            compact ? 'justify-center' : 'justify-between gap-2'
                                        } transition-all cursor-pointer relative ${
                                            active ? styles.navItemActive : styles.navItemIdle
                                        }`}
                                    >
                                        <span className="flex items-center gap-2.5 min-w-0">
                                            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                                            {!compact && <span className="truncate">{item.label}</span>}
                                        </span>
                                        {!compact && item.badge !== undefined && (
                                            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none shrink-0 ${
                                                item.badgeAlert
                                                    ? styles.pillDanger
                                                    : active
                                                        ? styles.navBadgeActive
                                                        : styles.pillNeutral
                                            }`}>
                                                {item.badge}
                                            </span>
                                        )}
                                        {compact && item.badge !== undefined && (
                                            <span className={`absolute top-1 end-1 w-2 h-2 rounded-full ${
                                                item.badgeAlert ? 'bg-rose-500' : 'bg-[#bef264]'
                                            }`} />
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                {/* Bottom Utility Footer */}
                <div className={`p-2.5 border-t space-y-2 ${styles.divider}`}>
                    {!compact && (
                        <div className="flex items-center justify-between gap-1.5">
                            <DemoRoleSwitchButton variant="navbar-mobile" />
                            <div className="flex items-center gap-1.5 ms-auto">
                                <button
                                    type="button"
                                    onClick={() => {
                                        onSetMobileOpen(false);
                                        if (isChatOpen) closeChat();
                                        else openChat();
                                    }}
                                    title={tx('Messages', 'الرسائل')}
                                    aria-label={tx('Messages', 'الرسائل')}
                                    className={`relative w-9 h-9 rounded-xl inline-flex items-center justify-center cursor-pointer ${
                                        isChatOpen ? styles.primaryBtn : styles.secondaryBtn
                                    }`}
                                >
                                    <MessageSquare className="w-4 h-4" />
                                    {chatUnreadCount > 0 && (
                                        <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                                            {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                                        </span>
                                    )}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        onSetMobileOpen(false);
                                        openBuddyChat();
                                    }}
                                    title={tx('Chat with Buddy', 'دردشة مع رفيقك')}
                                    aria-label={tx('Chat with Buddy', 'دردشة مع رفيقك')}
                                    className={`w-9 h-9 rounded-xl inline-flex items-center justify-center cursor-pointer ${styles.secondaryBtn}`}
                                >
                                    <BuddyAvatar avatar={user.avatar} size="xs" className="w-6 h-6" />
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        onSetMobileOpen(false);
                                        openThemeModal();
                                    }}
                                    title={tx('Theme', 'المظهر')}
                                    aria-label={tx('Change Theme', 'تغيير المظهر')}
                                    className={`w-9 h-9 rounded-xl inline-flex items-center justify-center cursor-pointer ${styles.secondaryBtn}`}
                                >
                                    <Palette className="w-4 h-4" />
                                </button>

                                {!isMobileDrawer && <NotificationCenter currentUser={user} />}
                            </div>
                        </div>
                    )}

                    <div className={`grid ${compact ? 'grid-cols-1' : 'grid-cols-2'} gap-1.5`}>
                        <button
                            type="button"
                            onClick={() => {
                                onSetMobileOpen(false);
                                navigate('/profile');
                            }}
                            title={tx('Profile', 'الملف الشخصي')}
                            aria-label={tx('Profile', 'الملف الشخصي')}
                            className={`min-h-9 py-1.5 px-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                                isOnProfile ? styles.primaryBtn : styles.secondaryBtn
                            }`}
                        >
                            <User className="w-3.5 h-3.5 shrink-0" />
                            {!compact && <span className="truncate">{tx('Profile', 'حسابي')}</span>}
                        </button>

                        <button
                            type="button"
                            onClick={handleLogout}
                            title={tx('Log out', 'تسجيل الخروج')}
                            aria-label={tx('Log out', 'تسجيل الخروج')}
                            className={`min-h-9 py-1.5 px-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all ${styles.dangerBtn}`}
                        >
                            <LogOut className="w-3.5 h-3.5 shrink-0" />
                            {!compact && <span className="truncate">{tx('Log out', 'خروج')}</span>}
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    const mobileQuickTabs: {
        id: string;
        label: string;
        icon: LucideIcon;
        section?: TeacherSectionId;
        sections?: TeacherSectionId[];
        action?: () => void;
    }[] = [
        { id: 'teaching_hub', label: tx('Hub', 'المركز'), icon: LayoutDashboard, section: 'overview', sections: ['overview', 'my_classes', 'board_studio', 'sessions'] },
        { id: 'students', label: tx('Students', 'الطلاب'), icon: Users, section: 'students' },
        { id: 'chat', label: tx('Chat', 'المحادثة'), icon: MessageCircle, section: 'chat' },
        { id: 'materials_hub', label: tx('Materials', 'المحتوى'), icon: FolderKanban, section: 'presentations', sections: ['ai_studio', 'presentations', 'library'] },
        { id: 'more', label: tx('Menu', 'القائمة'), icon: Menu, action: () => onSetMobileOpen(true) }
    ];

    return (
        <>
            {/* Mobile & Tablet Top App Bar */}
            <header
                data-snake-wall="top"
                className={`lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl pt-safe ${styles.mobileTopBar}`}
            >
                <div className="flex items-center gap-2 min-w-0">
                    <button
                        type="button"
                        onClick={() => onSetMobileOpen(true)}
                        className={`min-h-10 min-w-10 rounded-xl inline-flex items-center justify-center cursor-pointer shrink-0 ${styles.primaryBtn}`}
                        aria-label={tx('Open teacher menu', 'فتح قائمة المدرس')}
                    >
                        <Menu className="w-4 h-4" />
                    </button>
                    {!isOnDashboard && (
                        <button
                            type="button"
                            onClick={() => navigate('/')}
                            className={`min-h-10 min-w-10 rounded-xl inline-flex items-center justify-center cursor-pointer shrink-0 ${styles.secondaryBtn}`}
                            aria-label={tx('Back to dashboard', 'العودة للوحة التحكم')}
                        >
                            <ArrowLeft className="w-4 h-4 rtl-flip" />
                        </button>
                    )}
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-black truncate">
                            {styles.theme==="campus"?<CampusRobin/>:<MobileHeaderIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                            <span className="truncate">{mobileHeaderLabel}</span>
                        </div>
                        {selectedSummary && (
                            <div className={`text-[10px] font-bold truncate ${styles.mutedText}`}>
                                [{selectedSummary.tag}] {selectedSummary.name}
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <div ref={buddyRef} className="relative">
                        <button
                            type="button"
                            onClick={() => setBuddyOpen(prev => !prev)}
                            aria-expanded={buddyOpen}
                            aria-label={tx('Study Buddy', 'رفيقك')}
                            className={`min-h-10 min-w-10 rounded-xl inline-flex items-center justify-center cursor-pointer ${
                                buddyOpen ? styles.primaryBtn : styles.secondaryBtn
                            }`}
                        >
                            <BuddyAvatar avatar={user.avatar} size="xs" className="w-6 h-6" />
                        </button>
                        {buddyOpen && (
                            <div
                                role="dialog"
                                aria-label={tx('Buddy quick actions', 'إجراءات رفيقك')}
                                className={`absolute end-0 top-[calc(100%+0.5rem)] z-50 w-56 rounded-2xl p-3 space-y-2 ${styles.surfaceCard}`}
                            >
                                <button
                                    type="button"
                                    onClick={() => {
                                        setBuddyOpen(false);
                                        openBuddyChat();
                                    }}
                                    className={`w-full min-h-10 px-3 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer ${styles.primaryBtn}`}
                                >
                                    <MessageCircle className="w-4 h-4" />
                                    <span>{tx('Chat with Buddy', 'دردشة مع رفيقك')}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setBuddyOpen(false);
                                        navigate('/profile');
                                    }}
                                    className={`w-full min-h-10 px-3 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer ${styles.secondaryBtn}`}
                                >
                                    <Palette className="w-4 h-4" />
                                    <span>{tx('Customize Avatar', 'تعديل الأفاتار')}</span>
                                </button>
                            </div>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => (isChatOpen ? closeChat() : openChat())}
                        title={tx('Messages', 'الرسائل')}
                        aria-label={tx('Messages', 'الرسائل')}
                        className={`relative min-h-10 min-w-10 rounded-xl inline-flex items-center justify-center cursor-pointer ${styles.secondaryBtn}`}
                    >
                        <MessageSquare className="w-4 h-4" />
                        {chatUnreadCount > 0 && (
                            <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                                {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                            </span>
                        )}
                    </button>

                    <NotificationCenter currentUser={user} />
                </div>
            </header>

            {/* Mobile Slide-Over Drawer */}
            {mobileOpen && (
                <div
                    className="fixed inset-0 z-[140] lg:hidden flex"
                    onClick={() => onSetMobileOpen(false)}
                >
                    <div className="fixed inset-0 bg-black/55 backdrop-blur-xs" aria-hidden="true" />
                    <aside
                        onClick={(e) => e.stopPropagation()}
                        className={`relative z-10 w-[84vw] max-w-[300px] h-full overflow-hidden flex flex-col pt-safe pb-safe ${styles.sidebarShell}`}
                    >
                        {renderSidebarInner(true)}
                    </aside>
                </div>
            )}

            {/* Desktop Persistent Collapsible Sidebar */}
            <aside
                className={`hidden lg:flex flex-col shrink-0 lg:h-full rounded-[1.5rem] transition-[width] duration-200 overflow-visible relative z-30 ${
                    collapsed ? 'w-[76px]' : 'w-[244px] xl:w-[258px]'
                } ${styles.sidebarShell}`}
            >
                {renderSidebarInner(false)}
            </aside>

            {/* Mobile App-Style Bottom Navigation Bar for Teachers */}
            <nav
                data-snake-wall="bottom"
                aria-label={tx('Teacher quick navigation', 'التنقل السريع للمدرس')}
                className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe border-t select-none ${
                    styles.isBento
                        ? 'bg-white border-t-2 border-black shadow-[0_-2px_0_#000]'
                        : 'bg-[#11100e]/95 backdrop-blur-xl border-[#2b2722]'
                }`}
            >
                <div className="max-w-md mx-auto px-2 py-1 flex items-center justify-around">
                    {mobileQuickTabs.map(tab => {
                        const Icon = tab.icon;
                        const active = tab.sections
                            ? (isOnDashboard && tab.sections.includes(activeSection))
                            : tab.section
                                ? (isOnDashboard && activeSection === tab.section)
                                : mobileOpen;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                    if (tab.action) tab.action();
                                    else if (tab.sections && isOnDashboard && tab.sections.includes(activeSection)) return;
                                    else if (tab.section) onSelectSection(tab.section);
                                }}
                                className={`flex flex-col items-center justify-center min-h-[44px] min-w-[56px] py-1 px-2 rounded-xl transition-all cursor-pointer active:scale-95 relative ${
                                    styles.isBento
                                        ? active
                                            ? 'bg-[#bef264] text-black border-2 border-black font-black shadow-[1.5px_1.5px_0_#000]'
                                            : 'text-black/80 font-bold'
                                        : active
                                            ? 'text-[#bef264] font-black'
                                            : 'text-[#a8a29e] font-semibold'
                                }`}
                            >
                                <Icon className="w-5 h-5" aria-hidden="true" />
                                <span className="text-[10px] mt-0.5 leading-none">{tab.label}</span>
                                {tab.id === 'students' && pendingRequestsCount > 0 && (
                                    <span className="absolute top-1 end-2 w-2 h-2 rounded-full bg-rose-500" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </nav>
        </>
    );
};

export default TeacherSidebar;
