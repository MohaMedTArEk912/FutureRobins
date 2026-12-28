import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    GraduationCap,
    Users,
    Compass,
    Copy,
    ChevronDown,
    RefreshCw,
    BarChart3,
    Sparkles,
    MonitorPlay,
    UserPlus,
    MessageCircle,
    Search,
    ArrowUpCircle,
    ArrowDownCircle,
    Trash2,
    CheckCircle2,
    XCircle,
    FileCode,
    ArrowUpRight,
    BookOpen,
    Send,
    Award,
    Gamepad2,
    LogOut,
    MessageSquare,
    User,
    Menu,
    X,
    AlertTriangle,
    Palette
} from 'lucide-react';
import type {
    UserData,
    ClassSummary,
    SkillTrack,
    Quiz,
    ClanChatMessage
} from '../../types';
import { api } from '../../lib/api';
import { isRealtimeEnabled, subscribeBroadcast } from '../../lib/realtime';
import { useTheme } from '../../context/ThemeContext';
import { useNotification } from '../../context/NotificationContext';
import { useChat } from '../../context/ChatContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTeacherWorkspace } from '../../context/TeacherWorkspaceContext';
import { ClanEmblem } from '../social/ClassEmblem';
import { ClassCurriculumSection } from '../social/ClassCurriculumSection';
import { ClassAnalyticsLogsSection } from '../social/ClassAnalyticsLogsSection';
import { TeacherAiToolsSection } from '../social/TeacherAiToolsSection';
import { ClanChatSection } from '../social/ClassChatSection';
import PresentationLibraryManager from '../presentation/PresentationLibraryManager';
import Avatar from '../Avatar';
import { BuddyAvatar } from '../buddy/BuddyAvatar';
import DemoRoleSwitchButton from '../DemoRoleSwitchButton';
import NotificationCenter from '../NotificationCenter';
import TeacherBoardBrowser from './TeacherBoardBrowser';
import TeacherTrackQuizBrowser from './TeacherTrackQuizBrowser';
import { getTeacherThemeStyles, type TeacherSectionId } from './teacherTheme';
import {
    AdaptiveBentoWorkspace,
    type BentoModuleDefinition
} from '../workspace/AdaptiveBentoWorkspace';

interface TeacherDashboardProps {
    user: UserData;
    skillTracks: SkillTrack[];
    quizzes: Quiz[];
    onLogout: () => void;
    onSelectQuiz: (quiz: Quiz) => void;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
    user,
    skillTracks,
    quizzes,
    onLogout,
    onSelectQuiz
}) => {
    const navigate = useNavigate();
    const { theme } = useTheme();
    const styles = useMemo(() => getTeacherThemeStyles(theme), [theme]);
    const { showNotification } = useNotification();
    const { tx } = useLanguage();
    const { isOpen: isChatOpen, openChat, closeChat, openBuddyChat, unreadCount: chatUnreadCount } = useChat();
    const {
        activeSection,
        setActiveSection,
        myClasses,
        setMyClasses,
        loadingClasses,
        selectedClassId,
        setSelectedClassId,
        activeClan,
        setActiveClan,
        loadingActiveClan,
        activeClanError,
        isClassReady,
        loadMyClasses,
        loadActiveClan
    } = useTeacherWorkspace();

    const syncedClan = useMemo(
        () => (activeClan && activeClan.clanId === selectedClassId ? activeClan : null),
        [activeClan, selectedClassId]
    );
    const selectedClassSummary = useMemo(
        () => myClasses.find(c => c.clanId === selectedClassId) ?? null,
        [myClasses, selectedClassId]
    );
    const selectedClassIdRef = useRef(selectedClassId);
    useEffect(() => {
        selectedClassIdRef.current = selectedClassId;
    }, [selectedClassId]);

    // Workspace Controls (Invite / Roster / Chat / Search / Quick Preview Inputs)
    const [inviteQuery, setInviteQuery] = useState('');
    const [inviteResults, setInviteResults] = useState<UserData[]>([]);
    const [regeneratingLink, setRegeneratingLink] = useState(false);
    const [rosterSearch, setRosterSearch] = useState('');
    const [confirmKickUserId, setConfirmKickUserId] = useState<string | null>(null);
    const [classSearch, setClassSearch] = useState('');
    const [chatMessages, setChatMessages] = useState<ClanChatMessage[]>([]);
    const [chatDraftsByClass, setChatDraftsByClass] = useState<Record<string, string>>({});
    const [sendingQuickChatByClass, setSendingQuickChatByClass] = useState<Record<string, boolean>>({});
    const [quickQuizSearch, setQuickQuizSearch] = useState('');
    const [presetUploadTarget, setPresetUploadTarget] = useState<{ trackId: string; moduleId: string } | null>(null);
    const [presentationsVersion, setPresentationsVersion] = useState(0);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [buddyMenuOpen, setBuddyMenuOpen] = useState(false);
    const mobileMenuRef = useRef<HTMLDivElement>(null);
    const buddyPopoverRef = useRef<HTMLDivElement>(null);

    const activeChatDraft = selectedClassId ? (chatDraftsByClass[selectedClassId] ?? '') : '';
    const isSendingActiveQuickChat = Boolean(selectedClassId && sendingQuickChatByClass[selectedClassId]);

    const setChatDraftForClass = useCallback((clanId: string, value: string) => {
        if (!clanId) return;
        setChatDraftsByClass(prev => (prev[clanId] === value ? prev : { ...prev, [clanId]: value }));
    }, []);

    useEffect(() => {
        if (!mobileMenuOpen && !buddyMenuOpen) return;
        const onPointerDown = (e: MouseEvent) => {
            if (mobileMenuOpen && mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
                setMobileMenuOpen(false);
            }
            if (buddyMenuOpen && buddyPopoverRef.current && !buddyPopoverRef.current.contains(e.target as Node)) {
                setBuddyMenuOpen(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setMobileMenuOpen(false);
                setBuddyMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [mobileMenuOpen, buddyMenuOpen]);

    useEffect(() => {
        setInviteResults([]);
        setConfirmKickUserId(null);
    }, [selectedClassId]);

    useEffect(() => {
        if (!syncedClan) {
            setChatMessages([]);
            return;
        }
        let cancelled = false;
        void Promise.resolve().then(() => {
            if (!cancelled) {
                setChatMessages(syncedClan.chatMessages || []);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [syncedClan]);

    // Real-time class chat sync (Supabase Realtime)
    useEffect(() => {
        if (!syncedClan?.clanId || !isRealtimeEnabled()) return;
        const clanId = syncedClan.clanId;
        return subscribeBroadcast(`clan:${clanId}`, {
            new_clan_message: (msg: ClanChatMessage) => {
                setChatMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
            },
            clan_message_edited: ({ messageId, newContent, isEdited, updatedAt }: { messageId: string; newContent: string; isEdited?: boolean; updatedAt?: string }) => {
                setChatMessages(prev => prev.map(m => (m.id === messageId ? { ...m, content: newContent, isEdited: isEdited ?? true, updatedAt } : m)));
            },
            clan_message_deleted: ({ messageId }: { messageId: string }) => {
                setChatMessages(prev => prev.filter(m => m.id !== messageId));
            }
        });
    }, [syncedClan?.clanId]);

    const getInviteUrl = useCallback((code?: string) =>
        code && typeof window !== 'undefined' ? `${window.location.origin}/classes/join/${code}` : '', []);

    const handleCopyInviteLink = useCallback(async (code?: string) => {
        const url = getInviteUrl(code);
        if (!url) {
            showNotification('error', 'Invite link unavailable');
            return;
        }
        try {
            await navigator.clipboard.writeText(url);
            showNotification('success', 'Class invite link copied!');
        } catch {
            showNotification('error', 'Could not copy link');
        }
    }, [getInviteUrl, showNotification]);

    const handleRegenerateInvite = useCallback(async () => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        setRegeneratingLink(true);
        try {
            const res = await api.regenerateInviteCode(targetClanId, user.userId);
            setMyClasses(prev => prev.map(c => (c.clanId === targetClanId ? { ...c, inviteCode: res.inviteCode } : c)));
            if (selectedClassIdRef.current === targetClanId) {
                setActiveClan(prev => (prev && prev.clanId === targetClanId ? { ...prev, inviteCode: res.inviteCode } : prev));
            }
            showNotification('success', 'New invite link generated!');
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Failed to regenerate invite link');
        } finally {
            setRegeneratingLink(false);
        }
    }, [isClassReady, syncedClan, setActiveClan, setMyClasses, showNotification, user.userId]);

    const openClassSection = useCallback((clanId: string, section: TeacherSectionId = 'sessions') => {
        setSelectedClassId(clanId);
        setActiveSection(section);
    }, [setSelectedClassId, setActiveSection]);

    const handleInviteSearch = useCallback(async () => {
        if (!inviteQuery.trim() || !isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        const memberSet = new Set((syncedClan.members || []).map(m => m.userId));
        try {
            const results = await api.searchUsers(inviteQuery);
            if (selectedClassIdRef.current !== targetClanId) return;
            setInviteResults(results.filter((u: UserData) => !memberSet.has(u.userId)));
        } catch {
            if (selectedClassIdRef.current === targetClanId) {
                showNotification('error', 'Failed to search students');
            }
        }
    }, [inviteQuery, isClassReady, syncedClan, showNotification]);

    const handleSendSiteInvite = useCallback(async (targetUserId: string) => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        try {
            await api.inviteToClan(targetClanId, targetUserId, user.userId);
            showNotification('success', 'Class invitation sent!');
            if (selectedClassIdRef.current === targetClanId) {
                setInviteResults(prev => prev.filter(u => u.userId !== targetUserId));
            }
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Failed to invite student');
        }
    }, [isClassReady, syncedClan, showNotification, user.userId]);

    const handleJoinRequestDecision = useCallback(async (targetUserId: string, accept: boolean) => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        try {
            await api.handleJoinRequest(targetClanId, targetUserId, accept, user.userId);
            showNotification('success', accept ? 'Student admitted to class!' : 'Join request declined.');
            if (selectedClassIdRef.current === targetClanId) {
                await loadActiveClan(targetClanId, true);
            }
            await loadMyClasses(selectedClassIdRef.current || targetClanId);
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Failed to update join request');
        }
    }, [isClassReady, syncedClan, loadActiveClan, loadMyClasses, showNotification, user.userId]);

    const handleRoleChange = useCallback(async (targetUserId: string, newRole: 'elder' | 'member') => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        try {
            await api.updateMemberRole(targetClanId, targetUserId, newRole, user.userId);
            showNotification('success', newRole === 'elder' ? 'Promoted to Class Assistant!' : 'Changed role to Student.');
            if (selectedClassIdRef.current === targetClanId) {
                await loadActiveClan(targetClanId, true);
            }
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Failed to update role');
        }
    }, [isClassReady, syncedClan, loadActiveClan, showNotification, user.userId]);

    const handleRemoveMember = useCallback(async (targetUserId: string) => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        try {
            await api.kickMember(targetClanId, targetUserId, user.userId);
            setConfirmKickUserId(null);
            showNotification('success', 'Student removed from class.');
            if (selectedClassIdRef.current === targetClanId) {
                await loadActiveClan(targetClanId, true);
            }
            await loadMyClasses(selectedClassIdRef.current || targetClanId);
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Failed to remove student');
        }
    }, [isClassReady, syncedClan, loadActiveClan, loadMyClasses, showNotification, user.userId]);

    const handleSendChat = useCallback(async (content: string) => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        await api.sendClanMessage(targetClanId, content, user.userId);
        const fresh = await api.getClanMessages(targetClanId, user.userId);
        if (selectedClassIdRef.current === targetClanId) {
            setChatMessages(fresh);
        }
    }, [isClassReady, syncedClan, user.userId]);

    const handleSendQuickPreviewChat = useCallback(async () => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        const trimmed = (chatDraftsByClass[targetClanId] ?? '').trim();
        if (!trimmed || sendingQuickChatByClass[targetClanId]) return;

        setSendingQuickChatByClass(prev => ({ ...prev, [targetClanId]: true }));
        try {
            await api.sendClanMessage(targetClanId, trimmed, user.userId);
            setChatDraftsByClass(prev => ({ ...prev, [targetClanId]: '' }));
            const fresh = await api.getClanMessages(targetClanId, user.userId);
            if (selectedClassIdRef.current === targetClanId) {
                setChatMessages(fresh);
            }
            showNotification('success', 'Posted to class chat!');
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Could not send message');
        } finally {
            setSendingQuickChatByClass(prev => ({ ...prev, [targetClanId]: false }));
        }
    }, [isClassReady, syncedClan, chatDraftsByClass, sendingQuickChatByClass, user.userId, showNotification]);

    const handleEditChat = useCallback(async (messageId: string, content: string) => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        await api.editClanMessage(targetClanId, messageId, content, user.userId);
        const fresh = await api.getClanMessages(targetClanId, user.userId);
        if (selectedClassIdRef.current === targetClanId) {
            setChatMessages(fresh);
        }
    }, [isClassReady, syncedClan, user.userId]);

    const handleDeleteChat = useCallback(async (messageId: string) => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        await api.deleteClanMessage(targetClanId, messageId, user.userId);
        const fresh = await api.getClanMessages(targetClanId, user.userId);
        if (selectedClassIdRef.current === targetClanId) {
            setChatMessages(fresh);
        }
    }, [isClassReady, syncedClan, user.userId]);

    // Derived KPIs & Filtered Lists
    const totals = useMemo(() => {
        const totalClasses = myClasses.length;
        const totalStudents = myClasses.reduce((sum, c) => sum + Math.max(0, (c.memberCount || 1) - 1), 0);
        const finishedSessions = myClasses.reduce((sum, c) => sum + (c.finishedSessionsCount || 0), 0);
        const tracksConfigured = myClasses.filter(c => Boolean(c.trackId)).length;
        return { totalClasses, totalStudents, finishedSessions, tracksConfigured };
    }, [myClasses]);

    const trackMap = useMemo(
        () => new Map((skillTracks || []).map(t => [t.trackId, t])),
        [skillTracks]
    );

    const activeTrack = useMemo(
        () => (syncedClan?.trackId ? trackMap.get(syncedClan.trackId) ?? null : null),
        [syncedClan?.trackId, trackMap]
    );

    const filteredClasses = useMemo(() => {
        const q = classSearch.trim().toLowerCase();
        if (!q) return myClasses;
        return myClasses.filter(c => {
            const trackTitle = c.trackId ? (trackMap.get(c.trackId)?.title || '') : '';
            return (
                (c.name || '').toLowerCase().includes(q) ||
                (c.tag || '').toLowerCase().includes(q) ||
                trackTitle.toLowerCase().includes(q)
            );
        });
    }, [myClasses, classSearch, trackMap]);

    const filteredRoster = useMemo(() => {
        const members = syncedClan?.members || [];
        const q = rosterSearch.trim().toLowerCase();
        if (!q) return members;
        return members.filter(m =>
            (m.name || '').toLowerCase().includes(q) || (m.userId || '').toLowerCase().includes(q)
        );
    }, [syncedClan?.members, rosterSearch]);

    const renderClassLoadErrorCard = useCallback((compact = false) => {
        const classLabel = selectedClassSummary
            ? `[${selectedClassSummary.tag}] ${selectedClassSummary.name}`
            : tx('the selected class', 'الفصل المحدد');
        if (compact) {
            return (
                <div className={`p-3 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${styles.subtleBox}`}>
                    <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                            {tx(`Could not load ${classLabel}.`, `تعذر تحميل ${classLabel}.`)} {activeClanError}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => selectedClassId && void loadActiveClan(selectedClassId, true)}
                        className={`min-h-10 px-3 py-1.5 rounded-xl text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${styles.primaryBtn}`}
                    >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tx('Retry', 'إعادة المحاولة')}</span>
                    </button>
                </div>
            );
        }
        return (
            <div className={`p-6 sm:p-10 rounded-[1.75rem] text-center space-y-4 ${styles.surfaceCard}`}>
                <AlertTriangle className="w-12 h-12 mx-auto text-rose-500" aria-hidden="true" />
                <h2 className="text-xl font-black uppercase tracking-tight">
                    {tx(`Could not load ${classLabel}`, `تعذر تحميل ${classLabel}`)}
                </h2>
                <p className={`text-sm max-w-md mx-auto font-medium ${styles.mutedText}`}>
                    {activeClanError || tx('The class data failed to load. Retry to keep class actions in sync.', 'فشل تحميل بيانات الفصل. أعد المحاولة للحفاظ على تزامن الإجراءات.')}
                </p>
                <button
                    type="button"
                    onClick={() => selectedClassId && void loadActiveClan(selectedClassId, true)}
                    className={`min-h-11 px-6 py-3 rounded-2xl text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer ${styles.primaryBtn}`}
                >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>{tx('Retry Loading Class', 'إعادة تحميل الفصل')}</span>
                </button>
            </div>
        );
    }, [selectedClassSummary, selectedClassId, activeClanError, loadActiveClan, styles, tx]);

    const renderEmptyNoClassesCard = useCallback((contextMessage: string) => (
        <div className={`p-6 sm:p-10 md:p-12 rounded-[1.75rem] text-center space-y-4 ${styles.surfaceCard}`}>
            <GraduationCap className={`w-14 h-14 mx-auto ${styles.isBento ? 'text-black' : 'text-indigo-500'}`} />
            <h2 className="text-2xl font-black uppercase tracking-tight">No Classes Assigned Yet</h2>
            <p className={`text-sm max-w-md mx-auto font-medium ${styles.mutedText}`}>
                {contextMessage} Only an Administrator can create new classes and assign teachers or students.
            </p>
            <button
                type="button"
                onClick={() => setActiveSection('board_studio')}
                className={`px-6 py-3.5 rounded-2xl text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer ${styles.primaryBtn}`}
            >
                <MonitorPlay className="w-4 h-4" />
                <span>Open Interactive Board Practice</span>
            </button>
        </div>
    ), [styles, setActiveSection]);

    const renderClassCard = useCallback((cls: ClassSummary) => {
        const assignedTrack = cls.trackId ? trackMap.get(cls.trackId) : undefined;
        const studentsCount = Math.max(0, (cls.memberCount || 1) - 1);
        const totalSessions = assignedTrack?.modules?.length || 0;
        const isSelected = cls.clanId === selectedClassId;

        return (
            <div
                key={cls.clanId}
                className={`p-5 sm:p-6 rounded-[1.75rem] space-y-4 transition-all ${styles.surfaceCard} ${
                    isSelected && !styles.isBento ? 'ring-2 ring-indigo-500/40' : ''
                }`}
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <ClanEmblem logo={cls.logo} tag={cls.tag} name={cls.name} size="md" />
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-black ${styles.pillPrimary}`}>
                                    [{cls.tag}]
                                </span>
                                {assignedTrack ? (
                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black truncate max-w-[190px] ${styles.pillSuccess}`}>
                                        {assignedTrack.icon || '🗺️'} {assignedTrack.title}
                                    </span>
                                ) : (
                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${styles.pillWarning}`}>
                                        No Track Assigned
                                    </span>
                                )}
                            </div>
                            <h3 className="text-lg sm:text-xl font-black truncate mt-1">{cls.name}</h3>
                        </div>
                    </div>

                    {cls.inviteCode && (
                        <button
                            type="button"
                            onClick={() => void handleCopyInviteLink(cls.inviteCode)}
                            className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase flex items-center gap-1.5 shrink-0 cursor-pointer ${styles.secondaryBtn}`}
                            title="Copy student join link"
                        >
                            <Copy className="w-3 h-3" />
                            <span>{cls.inviteCode}</span>
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-3 gap-2 sm:gap-2.5 text-center">
                    <div className={`p-2 sm:p-2.5 rounded-xl ${styles.subtleBox}`}>
                        <div className={`text-[9px] sm:text-[10px] font-black uppercase ${styles.mutedText}`}>Students</div>
                        <div className="text-sm sm:text-base font-black">{studentsCount}</div>
                    </div>
                    <div className={`p-2 sm:p-2.5 rounded-xl ${styles.subtleBox}`}>
                        <div className={`text-[9px] sm:text-[10px] font-black uppercase ${styles.mutedText}`}>Finished</div>
                        <div className={`text-sm sm:text-base font-black ${styles.isBento ? '' : 'text-emerald-500'}`}>
                            {cls.finishedSessionsCount}{totalSessions > 0 ? `/${totalSessions}` : ''}
                        </div>
                    </div>
                    <div className={`p-2 sm:p-2.5 rounded-xl ${styles.subtleBox}`}>
                        <div className={`text-[9px] sm:text-[10px] font-black uppercase ${styles.mutedText}`}>Access</div>
                        <div className={`text-sm sm:text-base font-black ${styles.isBento ? '' : 'text-amber-500'}`}>
                            {cls.isPublic ? 'Public' : 'Invite'}
                        </div>
                    </div>
                </div>

                <div className="space-y-2 pt-1">
                    <button
                        type="button"
                        onClick={() => openClassSection(cls.clanId, 'sessions')}
                        className={`w-full py-2.5 px-3 rounded-xl text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer ${styles.primaryBtn}`}
                    >
                        <MonitorPlay className="w-3.5 h-3.5 shrink-0" />
                        <span>Enter Class Studio</span>
                    </button>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <button
                            type="button"
                            onClick={() => openClassSection(cls.clanId, 'students')}
                            className={`py-2 px-2.5 rounded-xl text-[11px] uppercase flex items-center justify-center gap-1 cursor-pointer ${styles.secondaryBtn}`}
                        >
                            <UserPlus className="w-3.5 h-3.5 shrink-0" />
                            <span>Students</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => openClassSection(cls.clanId, 'chat')}
                            className={`py-2 px-2.5 rounded-xl text-[11px] uppercase flex items-center justify-center gap-1 cursor-pointer ${styles.secondaryBtn}`}
                        >
                            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Chat</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => openClassSection(cls.clanId, 'analytics')}
                            className={`py-2 px-2.5 rounded-xl text-[11px] uppercase flex items-center justify-center gap-1 cursor-pointer ${styles.secondaryBtn}`}
                        >
                            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                            <span>Analytics</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => openClassSection(cls.clanId, 'ai_studio')}
                            className={`py-2 px-2.5 rounded-xl text-[11px] uppercase flex items-center justify-center gap-1 cursor-pointer ${styles.secondaryBtn}`}
                        >
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>AI Studio</span>
                        </button>
                    </div>
                </div>
            </div>
        );
    }, [trackMap, selectedClassId, styles, handleCopyInviteLink, openClassSection]);

    // --- All 9 Teacher Studio Modules Configured for 3-Stage Bento Workspace ---
    const teacherModules: BentoModuleDefinition[] = useMemo(() => {
        const pendingJoinReqs = syncedClan?.activeJoinRequests || [];
        const enrolledCount = syncedClan ? Math.max(0, (syncedClan.members?.length || 1) - 1) : totals.totalStudents;
        const completedSet = new Set((syncedClan?.completedSessions || []).map(s => s.moduleId));
        const trackModules = activeTrack?.modules || [];
        const filteredLibraryQuizzes = (() => {
            const q = quickQuizSearch.trim().toLowerCase();
            const list = q
                ? quizzes.filter(qz =>
                    (qz.title || '').toLowerCase().includes(q) ||
                    (qz.category || '').toLowerCase().includes(q)
                )
                : quizzes;
            return list.slice(0, 4);
        })();

        return [
            {
                id: 'sessions',
                title: 'Class Sessions & Curriculum',
                shortTitle: 'Sessions',
                category: 'Lesson Delivery',
                subtitle: 'Deliver ordered sessions, unlock student homework quizzes, and track module completion.',
                icon: Compass,
                accent: 'lime',
                defaultWeight: 'lg',
                badge: trackModules.length > 0 ? `${completedSet.size}/${trackModules.length}` : totals.finishedSessions,
                metrics: [
                    { label: 'Finished', value: syncedClan ? completedSet.size : totals.finishedSessions },
                    { label: 'Modules', value: trackModules.length || '—' },
                    { label: 'Class', value: syncedClan?.tag || selectedClassSummary?.tag || `${myClasses.length}` }
                ],
                inlineAction: {
                    label: 'Deliver Session →'
                },
                renderPreview: ({ openCenterTab }) => (
                    <div className="space-y-3">
                        {myClasses.length === 0 ? (
                            <div className={`p-3 rounded-xl text-xs font-bold ${styles.subtleBox}`}>
                                No class assigned yet. Ask an Administrator to assign a class, or practice on the Interactive Board!
                            </div>
                        ) : activeClanError ? (
                            renderClassLoadErrorCard(true)
                        ) : loadingActiveClan || !syncedClan ? (
                            <div className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${styles.subtleBox}`}>
                                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                                <span>{tx('Loading selected class…', 'جاري تحميل الفصل المحدد…')}</span>
                            </div>
                        ) : trackModules.length === 0 ? (
                            <div className={`p-3 rounded-xl text-xs font-bold ${styles.subtleBox}`}>
                                Class [{syncedClan.tag}] {syncedClan.name} has no curriculum track linked yet.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {trackModules.slice(0, 4).map((mod, idx) => {
                                    const done = completedSet.has(mod.moduleId);
                                    return (
                                        <div key={mod.moduleId} className={`p-2.5 rounded-xl flex items-center justify-between gap-2 ${styles.subtleBox}`}>
                                            <div className="min-w-0">
                                                <div className="text-xs font-black truncate">
                                                    S{idx + 1}: {mod.title}
                                                </div>
                                                <div className={`text-[10px] font-semibold ${styles.mutedText}`}>
                                                    {(mod.quizIds?.length || 0)} homework quiz{(mod.quizIds?.length || 0) === 1 ? '' : 'zes'}
                                                </div>
                                            </div>
                                            <span className={`px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase shrink-0 ${
                                                done ? styles.pillSuccess : styles.pillWarning
                                            }`}>
                                                {done ? 'Done' : 'Up Next'}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                        <div className="flex flex-wrap justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setActiveSection('board_studio')}
                                className={`px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider cursor-pointer ${styles.secondaryBtn}`}
                            >
                                Interactive Board
                            </button>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`px-4 py-2 rounded-xl text-xs uppercase tracking-wider cursor-pointer whitespace-nowrap ${styles.primaryBtn}`}
                            >
                                Open Sessions Tab ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    myClasses.length === 0 ? (
                        renderEmptyNoClassesCard('Once an Administrator assigns you a class, its curriculum sessions, slide decks, and homework status will appear here.')
                    ) : activeClanError ? (
                        renderClassLoadErrorCard()
                    ) : loadingActiveClan || !syncedClan ? (
                        <div className={`py-14 text-center rounded-[2rem] ${styles.surfaceCard}`}>
                            <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-indigo-600 mx-auto" />
                        </div>
                    ) : (
                        <ClassCurriculumSection
                            key={syncedClan.clanId}
                            clan={syncedClan}
                            user={user}
                            isTeacherOwner={true}
                            presentationsRefreshKey={presentationsVersion}
                            onRefreshClan={() => loadActiveClan(syncedClan.clanId, true)}
                            onRequestUploadSlides={(trackId, moduleId) => {
                                setPresetUploadTarget({ trackId, moduleId });
                                setActiveSection('presentations');
                            }}
                        />
                    )
                )
            },
            {
                id: 'board_studio',
                title: 'Interactive Teaching Board',
                shortTitle: 'Board',
                category: 'Live Studio',
                subtitle: 'Teach live with motion slide decks, pen annotations, laser pointer, and interactive wireframes.',
                icon: MonitorPlay,
                accent: 'yellow',
                defaultWeight: 'lg',
                metrics: [
                    { label: tx('Tracks', 'المسارات'), value: skillTracks.length },
                    myClasses.length === 0
                        ? { value: tx('Practice mode', 'وضع التدريب') }
                        : {
                            label: tx('Active Class', 'الفصل النشط'),
                            value: syncedClan
                                ? `[${syncedClan.tag}]`
                                : selectedClassSummary
                                    ? `[${selectedClassSummary.tag}]`
                                    : '…'
                        }
                ],
                inlineAction: {
                    label: tx('Launch Board →', 'فتح السبورة ←')
                },
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-stretch justify-between gap-2.5">
                        <div className={`flex-1 min-w-[180px] p-3 rounded-xl text-xs font-semibold flex items-center ${styles.subtleBox}`}>
                            Teach live with drawing, animations and polls.
                        </div>
                        <div className="flex flex-wrap items-stretch gap-2">
                            <button
                                type="button"
                                onClick={() => navigate('/admin/json-studio?type=presentation')}
                                className={`min-h-10 px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${styles.secondaryBtn}`}
                            >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>AI Slide JSON</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`min-h-10 px-4 py-2 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center cursor-pointer whitespace-nowrap ${styles.primaryBtn}`}
                            >
                                Open Board ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <TeacherBoardBrowser
                        key={presentationsVersion}
                        user={user}
                        skillTracks={skillTracks}
                        initialTrackId={syncedClan?.trackId}
                        selectedClassId={selectedClassId}
                        onUploadForModule={(trackId, moduleId) => {
                            setPresetUploadTarget({ trackId, moduleId });
                            setActiveSection('presentations');
                        }}
                    />
                )
            },
            {
                id: 'students',
                title: 'Students & Invites',
                shortTitle: 'Students',
                category: 'Class Roster',
                subtitle: 'Copy join links, admit pending join requests, invite learners, and assign class assistants.',
                icon: Users,
                accent: 'peach',
                defaultWeight: 'lg',
                badge: pendingJoinReqs.length > 0 ? `+${pendingJoinReqs.length}` : enrolledCount,
                badgeAlert: pendingJoinReqs.length > 0,
                metrics: [
                    { label: 'Enrolled', value: enrolledCount },
                    { label: 'Requests', value: pendingJoinReqs.length }
                ],
                inlineAction: syncedClan?.inviteCode
                    ? {
                        label: `Copy Code (${syncedClan.inviteCode})`,
                        disabled: !isClassReady,
                        onClick: () => void handleCopyInviteLink(syncedClan.inviteCode)
                    }
                    : undefined,
                renderPreview: ({ openCenterTab }) => (
                    <div className="space-y-3">
                        {myClasses.length === 0 ? (
                            <div className={`p-3 rounded-xl text-xs font-bold ${styles.subtleBox}`}>
                                Select an assigned class to manage student invites and join requests.
                            </div>
                        ) : activeClanError ? (
                            renderClassLoadErrorCard(true)
                        ) : loadingActiveClan || !syncedClan ? (
                            <div className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${styles.subtleBox}`}>
                                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                                <span>{tx('Loading class roster…', 'جاري تحميل قائمة الطلاب…')}</span>
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 ${styles.subtleBox}`}>
                                        <span>Class Join Code:</span>
                                        <span className="font-mono font-black">{syncedClan.inviteCode || '—'}</span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {syncedClan.inviteCode && (
                                            <button
                                                type="button"
                                                disabled={!isClassReady}
                                                onClick={() => void handleCopyInviteLink(syncedClan.inviteCode)}
                                                className={`min-h-10 px-3.5 py-2 rounded-xl text-xs uppercase flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${styles.secondaryBtn}`}
                                            >
                                                <Copy className="w-3.5 h-3.5" />
                                                <span>Copy Join Link</span>
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={openCenterTab}
                                            className={`min-h-10 px-4 py-2 rounded-xl text-xs uppercase cursor-pointer ${styles.primaryBtn}`}
                                        >
                                            Full Roster ⤢
                                        </button>
                                    </div>
                                </div>

                                {pendingJoinReqs.length > 0 ? (
                                    <div className="space-y-1.5">
                                        <div className="text-[10px] font-black uppercase tracking-wider">
                                            Pending Join Requests ({pendingJoinReqs.length}) — Approve Instantly:
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {pendingJoinReqs.slice(0, 4).map(req => (
                                                <div key={req.userId} className={`p-2.5 rounded-xl flex items-center justify-between gap-2 ${styles.subtleBox}`}>
                                                    <span className="text-xs font-black truncate">{req.userId}</span>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            type="button"
                                                            disabled={!isClassReady}
                                                            onClick={() => void handleJoinRequestDecision(req.userId, true)}
                                                            className={`px-2.5 py-1 rounded-lg text-[10px] cursor-pointer disabled:opacity-50 ${styles.successBtn}`}
                                                        >
                                                            Approve
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={!isClassReady}
                                                            onClick={() => void handleJoinRequestDecision(req.userId, false)}
                                                            className={`px-2 py-1 rounded-lg text-[10px] cursor-pointer disabled:opacity-50 ${styles.dangerBtn}`}
                                                        >
                                                            Decline
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className={`p-2.5 rounded-xl text-xs font-semibold ${styles.subtleBox}`}>
                                        {enrolledCount} student{enrolledCount === 1 ? '' : 's'} enrolled in [{syncedClan.tag}] {syncedClan.name}. Zero pending join requests.
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                ),
                renderWorkspace: () => (
                    myClasses.length === 0 ? (
                        renderEmptyNoClassesCard('Once an Administrator assigns you a class, you can share student invite links, approve requests, and manage your roster here.')
                    ) : activeClanError ? (
                        renderClassLoadErrorCard()
                    ) : loadingActiveClan || !syncedClan ? (
                        <div className={`py-14 text-center rounded-[2rem] ${styles.surfaceCard}`}>
                            <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-indigo-600 mx-auto" />
                        </div>
                    ) : (
                        <div className="space-y-6">
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                                <div className={`p-6 rounded-[2rem] space-y-4 ${styles.surfaceCard}`}>
                                    <div className="flex items-center justify-between gap-2">
                                        <h2 className="text-sm font-black uppercase tracking-wider">Shareable Invite Link</h2>
                                        <span className={`px-2.5 py-0.5 rounded-md font-mono text-xs font-black ${styles.pillPrimary}`}>
                                            {syncedClan.inviteCode || 'NONE'}
                                        </span>
                                    </div>
                                    <p className={`text-xs font-medium ${styles.mutedText}`}>
                                        Send this link or join code to your students so they join <span className="font-bold">[{syncedClan.tag}] {syncedClan.name}</span> directly.
                                    </p>
                                    <div className="flex flex-col sm:flex-row gap-2">
                                        <input
                                            readOnly
                                            value={getInviteUrl(syncedClan.inviteCode)}
                                            className={`flex-1 px-3 py-2.5 rounded-xl text-xs font-mono ${styles.input}`}
                                        />
                                        <div className="flex gap-2 shrink-0">
                                            <button
                                                type="button"
                                                disabled={!isClassReady}
                                                onClick={() => void handleCopyInviteLink(syncedClan.inviteCode)}
                                                className={`px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${styles.primaryBtn}`}
                                            >
                                                <Copy className="w-3.5 h-3.5" />
                                                <span>Copy Link</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={regeneratingLink || !isClassReady}
                                                onClick={() => void handleRegenerateInvite()}
                                                className={`px-3 py-2.5 rounded-xl cursor-pointer disabled:opacity-50 ${styles.secondaryBtn}`}
                                                title="Generate a fresh invite code"
                                            >
                                                <RefreshCw className={`w-4 h-4 ${regeneratingLink ? 'animate-spin' : ''}`} />
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <div className={`p-6 rounded-[2rem] space-y-4 ${styles.surfaceCard}`}>
                                    <h2 className="text-sm font-black uppercase tracking-wider">Invite Registered Students</h2>
                                    <div className="flex gap-2">
                                        <input
                                            value={inviteQuery}
                                            disabled={!isClassReady}
                                            onChange={e => setInviteQuery(e.target.value)}
                                            onKeyDown={e => e.key === 'Enter' && void handleInviteSearch()}
                                            placeholder="Search student by name or email..."
                                            className={`flex-1 px-4 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50 ${styles.input}`}
                                        />
                                        <button
                                            type="button"
                                            disabled={!isClassReady}
                                            onClick={() => void handleInviteSearch()}
                                            className={`px-4 py-2.5 rounded-xl text-xs uppercase cursor-pointer shrink-0 disabled:opacity-50 ${styles.primaryBtn}`}
                                        >
                                            Search
                                        </button>
                                    </div>
                                    {inviteResults.length > 0 && (
                                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                            {inviteResults.map(stu => (
                                                <div key={stu.userId} className={`p-3 rounded-xl flex items-center justify-between gap-2 ${styles.subtleBox}`}>
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-sm truncate">{stu.name}</div>
                                                        <div className={`text-xs truncate ${styles.mutedText}`}>{stu.email}</div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={!isClassReady}
                                                        onClick={() => void handleSendSiteInvite(stu.userId)}
                                                        className={`px-3.5 py-1.5 rounded-lg text-xs cursor-pointer shrink-0 disabled:opacity-50 ${styles.successBtn}`}
                                                    >
                                                        Send Invite
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {(syncedClan.activeJoinRequests?.length || 0) > 0 && (
                                <div className={`p-6 rounded-[2rem] space-y-3 ${styles.surfaceCard}`}>
                                    <h2 className="text-sm font-black uppercase tracking-wider">
                                        Pending Join Requests ({syncedClan.activeJoinRequests?.length})
                                    </h2>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {syncedClan.activeJoinRequests?.map(req => (
                                            <div key={req.userId} className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 ${styles.subtleBox}`}>
                                                <div className="min-w-0">
                                                    <div className="font-black text-sm truncate">{req.userId}</div>
                                                    <div className={`text-[11px] font-semibold ${styles.mutedText}`}>
                                                        Requested {new Date(req.createdAt).toLocaleDateString()}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <button
                                                        type="button"
                                                        disabled={!isClassReady}
                                                        onClick={() => void handleJoinRequestDecision(req.userId, true)}
                                                        className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50 ${styles.successBtn}`}
                                                    >
                                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                                        <span>Approve</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={!isClassReady}
                                                        onClick={() => void handleJoinRequestDecision(req.userId, false)}
                                                        className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50 ${styles.dangerBtn}`}
                                                    >
                                                        <XCircle className="w-3.5 h-3.5" />
                                                        <span>Decline</span>
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className={`p-6 rounded-[2rem] space-y-4 ${styles.surfaceCard}`}>
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <h2 className="text-sm font-black uppercase tracking-wider">
                                        Class Roster ({syncedClan.members.length})
                                    </h2>
                                    <div className="relative w-full sm:w-64">
                                        <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${styles.mutedText}`} />
                                        <input
                                            value={rosterSearch}
                                            onChange={e => setRosterSearch(e.target.value)}
                                            placeholder="Filter enrolled members..."
                                            className={`w-full pl-8 pr-3 py-2 rounded-xl text-xs font-bold ${styles.input}`}
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                                    {filteredRoster.map(m => {
                                        const isLeaderRow = m.role === 'leader' || m.userId === syncedClan.leaderId;
                                        const isConfirmingKick = confirmKickUserId === m.userId;

                                        return (
                                            <div key={m.userId} className={`p-4 rounded-2xl flex flex-col justify-between gap-3 ${styles.subtleBox}`}>
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className={`w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center font-black text-xs shrink-0 ${styles.pillPrimary}`}>
                                                        {m.avatar
                                                            ? <Avatar config={m.avatar} size="sm" className="w-full h-full" />
                                                            : (m.name || m.userId || 'U').slice(0, 2).toUpperCase()}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="font-black text-sm truncate">{m.name || m.userId}</div>
                                                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                                                isLeaderRow
                                                                    ? styles.pillWarning
                                                                    : m.role === 'elder'
                                                                        ? styles.pillPrimary
                                                                        : styles.pillNeutral
                                                            }`}>
                                                                {isLeaderRow ? 'Teacher' : m.role === 'elder' ? 'Assistant' : 'Student'}
                                                            </span>
                                                            <span className={`text-[11px] font-bold ${styles.mutedText}`}>
                                                                {m.contribution || 0} XP
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>

                                                {!isLeaderRow && (
                                                    <div className={`pt-2.5 border-t flex items-center justify-between gap-2 ${styles.divider}`}>
                                                        <button
                                                            type="button"
                                                            disabled={!isClassReady}
                                                            onClick={() => void handleRoleChange(m.userId, m.role === 'elder' ? 'member' : 'elder')}
                                                            className={`px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50 ${styles.secondaryBtn}`}
                                                        >
                                                            {m.role === 'elder' ? (
                                                                <>
                                                                    <ArrowDownCircle className="w-3.5 h-3.5" />
                                                                    <span>Set Student</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <ArrowUpCircle className="w-3.5 h-3.5" />
                                                                    <span>Make Assistant</span>
                                                                </>
                                                            )}
                                                        </button>

                                                        {isConfirmingKick ? (
                                                            <div className="flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    disabled={!isClassReady}
                                                                    onClick={() => void handleRemoveMember(m.userId)}
                                                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] cursor-pointer disabled:opacity-50 ${styles.dangerBtn}`}
                                                                >
                                                                    Confirm
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setConfirmKickUserId(null)}
                                                                    className={`px-2 py-1.5 rounded-xl text-[11px] cursor-pointer ${styles.secondaryBtn}`}
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                disabled={!isClassReady}
                                                                onClick={() => setConfirmKickUserId(m.userId)}
                                                                className={`p-1.5 rounded-xl cursor-pointer disabled:opacity-50 ${styles.dangerBtn}`}
                                                                title="Remove from class"
                                                                aria-label={`Remove ${m.name || m.userId}`}
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )
                )
            },
            {
                id: 'my_classes',
                title: 'Assigned Classes',
                shortTitle: 'Classes',
                category: 'Cohorts',
                subtitle: 'Switch active cohorts, copy class join codes, and view per-class session progress.',
                icon: GraduationCap,
                accent: 'sky',
                defaultWeight: 'lg',
                badge: totals.totalClasses,
                metrics: [
                    { label: 'Classes', value: totals.totalClasses },
                    { label: 'Students', value: totals.totalStudents }
                ],
                renderPreview: ({ openCenterTab }) => (
                    <div className="space-y-3">
                        {myClasses.length === 0 ? (
                            <div className={`p-3 rounded-xl text-xs font-bold ${styles.subtleBox}`}>
                                No classes assigned yet. Once an Admin assigns you a class, it will appear here.
                            </div>
                        ) : (
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-2">
                                {myClasses.slice(0, 4).map(cls => {
                                    const isCurrent = cls.clanId === selectedClassId;
                                    return (
                                        <div
                                            key={cls.clanId}
                                            onClick={() => setSelectedClassId(cls.clanId)}
                                            className={`p-3 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition-all ${styles.subtleBox} ${
                                                isCurrent ? 'ring-2 ring-inset ring-black dark:ring-[#bef264]' : ''
                                            }`}
                                        >
                                            <div className="min-w-0">
                                                <div className="text-xs font-black truncate">
                                                    [{cls.tag}] {cls.name}
                                                </div>
                                                <div className={`text-[10px] font-semibold ${styles.mutedText}`}>
                                                    {Math.max(0, (cls.memberCount || 1) - 1)} students · {cls.finishedSessionsCount} done
                                                </div>
                                            </div>
                                            {isCurrent && (
                                                <span className={`px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase shrink-0 whitespace-nowrap ${styles.pillSuccess}`}>
                                                    Active
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`px-4 py-2 rounded-xl text-xs uppercase tracking-wider cursor-pointer whitespace-nowrap ${styles.primaryBtn}`}
                            >
                                View All Classes ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <div className="space-y-4">
                        {myClasses.length > 0 && (
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                                <span className={`px-3 py-1 rounded-full text-xs font-black uppercase ${styles.pillNeutral}`}>
                                    {myClasses.length} Assigned Class{myClasses.length === 1 ? '' : 'es'}
                                </span>
                                <div className="relative w-full sm:w-72">
                                    <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${styles.mutedText}`} />
                                    <input
                                        type="text"
                                        value={classSearch}
                                        onChange={e => setClassSearch(e.target.value)}
                                        placeholder="Search classes by name, tag, or track..."
                                        className={`w-full pl-10 pr-4 py-2 rounded-xl text-xs font-bold ${styles.input}`}
                                    />
                                </div>
                            </div>
                        )}
                        {loadingClasses ? (
                            <div className={`py-14 text-center rounded-[2rem] ${styles.surfaceCard}`}>
                                <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-indigo-600 mx-auto" />
                            </div>
                        ) : myClasses.length === 0 ? (
                            renderEmptyNoClassesCard('You do not have any classes assigned yet.')
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {filteredClasses.map(cls => renderClassCard(cls))}
                            </div>
                        )}
                    </div>
                )
            },
            {
                id: 'analytics',
                title: 'Analytics & Student Logs',
                shortTitle: 'Analytics',
                category: 'Insights',
                subtitle: 'Inspect per-student quiz logs, mastery trends, weak topics, and homework completion.',
                icon: BarChart3,
                accent: 'teal',
                defaultWeight: 'md',
                metrics: [
                    { label: 'Students', value: enrolledCount },
                    { label: 'Sessions Done', value: syncedClan ? completedSet.size : totals.finishedSessions }
                ],
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-stretch justify-between gap-3">
                        <div className="grid grid-cols-3 gap-2 flex-1 min-w-[220px]">
                            <div className={`p-2.5 rounded-xl text-center ${styles.subtleBox}`}>
                                <div className={`text-[9px] font-black uppercase ${styles.mutedText}`}>Cohort</div>
                                <div className="text-sm font-black truncate">{syncedClan?.tag || selectedClassSummary?.tag || '—'}</div>
                            </div>
                            <div className={`p-2.5 rounded-xl text-center ${styles.subtleBox}`}>
                                <div className={`text-[9px] font-black uppercase ${styles.mutedText}`}>Learners</div>
                                <div className="text-sm font-black">{enrolledCount}</div>
                            </div>
                            <div className={`p-2.5 rounded-xl text-center ${styles.subtleBox}`}>
                                <div className={`text-[9px] font-black uppercase ${styles.mutedText}`}>Finished</div>
                                <div className="text-sm font-black">{syncedClan ? completedSet.size : totals.finishedSessions}</div>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={openCenterTab}
                            className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center cursor-pointer whitespace-nowrap ${styles.primaryBtn}`}
                        >
                            Open Student Logs ⤢
                        </button>
                    </div>
                ),
                renderWorkspace: () => (
                    myClasses.length === 0 ? (
                        renderEmptyNoClassesCard('Once an Administrator assigns you a class, cohort analytics, weak topics, and individual student logs will appear here.')
                    ) : activeClanError ? (
                        renderClassLoadErrorCard()
                    ) : loadingActiveClan || !syncedClan ? (
                        <div className={`py-14 text-center rounded-[2rem] ${styles.surfaceCard}`}>
                            <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-indigo-600 mx-auto" />
                        </div>
                    ) : (
                        <ClassAnalyticsLogsSection
                            key={syncedClan.clanId}
                            clan={syncedClan}
                            user={user}
                            onOpenAiCoach={() => setActiveSection('ai_studio')}
                        />
                    )
                )
            },
            {
                id: 'ai_studio',
                title: 'AI Quiz & Lesson Studio',
                shortTitle: 'AI Studio',
                category: 'Generative AI',
                subtitle: 'Turn lesson slide JSON into homework quizzes and generate targeted remediation questions.',
                icon: Sparkles,
                accent: 'rose',
                defaultWeight: 'md',
                inlineAction: {
                    label: 'Generate Quiz →'
                },
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-stretch justify-between gap-3">
                        <div className={`flex-1 min-w-[200px] p-3 rounded-xl text-xs font-semibold flex items-center ${styles.subtleBox}`}>
                            Generate quizzes from your slides.
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => navigate('/admin/json-studio')}
                                className={`px-3.5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center cursor-pointer whitespace-nowrap ${styles.secondaryBtn}`}
                            >
                                JSON Studio ↗
                            </button>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center cursor-pointer whitespace-nowrap ${styles.primaryBtn}`}
                            >
                                Open Studio ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    myClasses.length === 0 ? (
                        renderEmptyNoClassesCard('Once an Administrator assigns you a class, you can generate quiz questions from slides JSON and run AI lesson coaching here.')
                    ) : activeClanError ? (
                        renderClassLoadErrorCard()
                    ) : loadingActiveClan || !syncedClan ? (
                        <div className={`py-14 text-center rounded-[2rem] ${styles.surfaceCard}`}>
                            <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-indigo-600 mx-auto" />
                        </div>
                    ) : (
                        <TeacherAiToolsSection
                            key={syncedClan.clanId}
                            clan={syncedClan}
                            user={user}
                            onQuizPublished={() => loadActiveClan(syncedClan.clanId, true)}
                        />
                    )
                )
            },
            {
                id: 'chat',
                title: 'Class Chat & Updates',
                shortTitle: 'Chat',
                category: 'Communication',
                subtitle: 'Post quick class announcements, homework reminders, and answer student questions live.',
                icon: MessageCircle,
                accent: 'violet',
                defaultWeight: 'md',
                badge: chatMessages.length > 0 ? chatMessages.length : undefined,
                metrics: [{ label: 'Messages', value: chatMessages.length }],
                renderPreview: ({ openCenterTab }) => (
                    <div className="space-y-3">
                        {myClasses.length === 0 ? (
                            <div className={`p-3 rounded-xl text-xs font-bold ${styles.subtleBox}`}>
                                Assign or select a class first to post class messages.
                            </div>
                        ) : activeClanError ? (
                            renderClassLoadErrorCard(true)
                        ) : loadingActiveClan || !syncedClan ? (
                            <div className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${styles.subtleBox}`}>
                                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                                <span>{tx('Loading class chat…', 'جاري تحميل محادثة الفصل…')}</span>
                            </div>
                        ) : (
                            <>
                                <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                                    {chatMessages.length === 0 ? (
                                        <div className={`p-2.5 rounded-xl text-xs font-semibold ${styles.subtleBox}`}>
                                            No messages in [{syncedClan.tag}] yet. Send a quick update below!
                                        </div>
                                    ) : (
                                        chatMessages.slice(-2).map(msg => (
                                            <div key={msg.id} className={`p-2.5 rounded-xl text-xs ${styles.subtleBox}`}>
                                                <span className="font-black mr-1.5">{msg.senderName}:</span>
                                                <span>{msg.content}</span>
                                            </div>
                                        ))
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="text"
                                        disabled={!isClassReady || isSendingActiveQuickChat}
                                        value={activeChatDraft}
                                        onChange={e => setChatDraftForClass(syncedClan.clanId, e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && void handleSendQuickPreviewChat()}
                                        placeholder={`Quick message to [${syncedClan.tag}]...`}
                                        className={`flex-1 min-w-[8rem] px-3 py-2 rounded-xl text-xs font-bold disabled:opacity-50 ${styles.input}`}
                                    />
                                    <button
                                        type="button"
                                        disabled={!isClassReady || isSendingActiveQuickChat || !activeChatDraft.trim()}
                                        onClick={() => void handleSendQuickPreviewChat()}
                                        className={`min-h-10 px-3.5 py-2 rounded-xl text-xs uppercase flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50 ${styles.primaryBtn}`}
                                    >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>Send</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={openCenterTab}
                                        className={`min-h-10 px-3 py-2 rounded-xl text-xs uppercase cursor-pointer whitespace-nowrap ${styles.secondaryBtn}`}
                                    >
                                        Full Chat ⤢
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                ),
                renderWorkspace: () => (
                    myClasses.length === 0 ? (
                        renderEmptyNoClassesCard('Once an Administrator assigns you a class, you can chat with students and share class resources here.')
                    ) : activeClanError ? (
                        renderClassLoadErrorCard()
                    ) : loadingActiveClan || !syncedClan ? (
                        <div className={`py-14 text-center rounded-[2rem] ${styles.surfaceCard}`}>
                            <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-indigo-600 mx-auto" />
                        </div>
                    ) : (
                        <ClanChatSection
                            key={syncedClan.clanId}
                            clan={syncedClan}
                            currentUser={user}
                            messages={chatMessages}
                            draft={activeChatDraft}
                            onDraftChange={(val) => setChatDraftForClass(syncedClan.clanId, val)}
                            disabled={!isClassReady}
                            onSendMessage={handleSendChat}
                            onEditMessage={handleEditChat}
                            onDeleteMessage={handleDeleteChat}
                            isLeader={true}
                            isElder={true}
                            isBento={styles.isBento}
                            onMarkAsRead={() => {}}
                        />
                    )
                )
            },
            {
                id: 'presentations',
                title: 'Presentations & JSON',
                shortTitle: 'Slides',
                category: 'Slide Library',
                subtitle: 'Upload slide JSON files, download starter templates, and attach decks to modules.',
                icon: FileCode,
                accent: 'sky',
                defaultWeight: 'sm',
                renderPreview: ({ openCenterTab }) => (
                    <div className="flex flex-wrap items-stretch justify-between gap-3">
                        <div className={`flex-1 min-w-[200px] p-3 rounded-xl text-xs font-semibold flex items-center ${styles.subtleBox}`}>
                            Upload slide decks and link them to sessions.
                        </div>
                        <div className="flex items-stretch gap-2">
                            <button
                                type="button"
                                onClick={() => navigate('/admin/json-studio?type=presentation')}
                                className={`px-3.5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center cursor-pointer whitespace-nowrap ${styles.secondaryBtn}`}
                            >
                                AI Slides ↗
                            </button>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center cursor-pointer whitespace-nowrap ${styles.primaryBtn}`}
                            >
                                Open Library ⤢
                            </button>
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <PresentationLibraryManager
                        key={presetUploadTarget ? `${presetUploadTarget.trackId}:${presetUploadTarget.moduleId}` : 'default'}
                        currentUser={user}
                        skillTracks={skillTracks}
                        classes={myClasses}
                        isAdminView={false}
                        initialUploadTrackId={presetUploadTarget?.trackId}
                        initialUploadModuleId={presetUploadTarget?.moduleId}
                        onChanged={() => {
                            setPresetUploadTarget(null);
                            setPresentationsVersion(v => v + 1);
                            void loadMyClasses();
                        }}
                    />
                )
            },
            {
                id: 'library',
                title: 'Tracks & Quiz Library',
                shortTitle: 'Library',
                category: 'Catalog',
                subtitle: 'Browse all curriculum tracks and preview any quiz before assigning it to your students.',
                icon: BookOpen,
                accent: 'lime',
                defaultWeight: 'sm',
                badge: quizzes.length,
                metrics: [
                    { label: 'Tracks', value: skillTracks.length },
                    { label: 'Quizzes', value: quizzes.length }
                ],
                renderPreview: ({ openCenterTab }) => (
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative flex-1 min-w-[8rem]">
                                <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${styles.mutedText}`} />
                                <input
                                    type="text"
                                    value={quickQuizSearch}
                                    onChange={e => setQuickQuizSearch(e.target.value)}
                                    placeholder="Quick search quiz to preview..."
                                    className={`w-full pl-8 pr-3 py-2 rounded-xl text-xs font-bold ${styles.input}`}
                                />
                            </div>
                            <button
                                type="button"
                                onClick={openCenterTab}
                                className={`px-4 py-2 rounded-xl text-xs uppercase cursor-pointer shrink-0 whitespace-nowrap ${styles.primaryBtn}`}
                            >
                                Browse Catalog ⤢
                            </button>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                            {filteredLibraryQuizzes.map(qz => (
                                <div key={qz.id} className={`p-2.5 rounded-xl flex items-center justify-between gap-2 ${styles.subtleBox}`}>
                                    <div className="min-w-0">
                                        <div className="text-xs font-black truncate">{qz.title}</div>
                                        <div className={`text-[10px] truncate ${styles.mutedText}`}>
                                            {qz.category || 'General'} · {qz.questions?.length || 0} Qs
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => onSelectQuiz(qz)}
                                        className={`px-2.5 py-1 rounded-lg text-[10px] uppercase cursor-pointer shrink-0 whitespace-nowrap ${styles.secondaryBtn}`}
                                    >
                                        Try Quiz
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                ),
                renderWorkspace: () => (
                    <TeacherTrackQuizBrowser
                        skillTracks={skillTracks}
                        quizzes={quizzes}
                        initialTrackId={syncedClan?.trackId}
                        onSelectQuiz={onSelectQuiz}
                    />
                )
            }
        ];
    }, [
        syncedClan,
        selectedClassSummary,
        activeTrack,
        activeClanError,
        isClassReady,
        totals,
        myClasses,
        selectedClassId,
        skillTracks,
        quizzes,
        quickQuizSearch,
        styles,
        loadingActiveClan,
        loadingClasses,
        user,
        presentationsVersion,
        inviteQuery,
        inviteResults,
        regeneratingLink,
        rosterSearch,
        filteredRoster,
        confirmKickUserId,
        classSearch,
        filteredClasses,
        chatMessages,
        activeChatDraft,
        isSendingActiveQuickChat,
        setChatDraftForClass,
        presetUploadTarget,
        setActiveSection,
        setSelectedClassId,
        loadActiveClan,
        loadMyClasses,
        navigate,
        handleCopyInviteLink,
        handleRegenerateInvite,
        handleInviteSearch,
        handleSendSiteInvite,
        handleJoinRequestDecision,
        handleRoleChange,
        handleRemoveMember,
        handleSendChat,
        handleSendQuickPreviewChat,
        handleEditChat,
        handleDeleteChat,
        getInviteUrl,
        renderEmptyNoClassesCard,
        renderClassLoadErrorCard,
        renderClassCard,
        onSelectQuiz,
        tx
    ]);

    // Compact Command Center Top Banner (above Stage 1/2 Mosaic)
    const hasAssignedTracks = totals.totalClasses > 0 && totals.tracksConfigured > 0;
    const mosaicHeaderBanner = (
        <section className={`rounded-[1.75rem] p-4 sm:p-6 ${styles.heroBanner}`}>
            <div className="flex items-center gap-3 sm:gap-4">
                <button
                    type="button"
                    onClick={() => setBuddyMenuOpen(prev => !prev)}
                    title={tx('Buddy', 'رفيقك')}
                    aria-label={tx('Open Buddy menu', 'فتح قائمة رفيقك')}
                    className="shrink-0 rounded-full cursor-pointer transition-transform hover:scale-105 active:scale-95"
                >
                    <Avatar config={user.avatar} size="md" className="sm:size-16!" />
                </button>
                <div className="min-w-0 space-y-1">
                    <h1 className="text-xl sm:text-3xl font-black tracking-tight [overflow-wrap:anywhere]">
                        Welcome back, {user.name}
                    </h1>
                </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 mt-4">
                <div className={`px-3.5 py-2.5 rounded-2xl ${styles.kpiTile('neutral')}`}>
                    <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('My Classes', 'فصولي')}</div>
                    <div className="text-xl font-black">{totals.totalClasses}</div>
                </div>
                <div className={`px-3.5 py-2.5 rounded-2xl ${styles.kpiTile('indigo')}`}>
                    <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('Students Enrolled', 'الطلاب المسجلون')}</div>
                    <div className="text-xl font-black">{totals.totalStudents}</div>
                </div>
                <div className={`px-3.5 py-2.5 rounded-2xl ${styles.kpiTile('emerald')}`}>
                    <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('Sessions Finished', 'الحصص المكتملة')}</div>
                    <div className="text-xl font-black">{totals.finishedSessions}</div>
                </div>
                <div className={`px-3.5 py-2.5 rounded-2xl ${styles.kpiTile('amber')}`}>
                    <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('Active Tracks', 'المسارات النشطة')}</div>
                    <div className={hasAssignedTracks ? 'text-xl font-black' : 'text-sm sm:text-base font-black leading-snug mt-0.5'}>
                        {hasAssignedTracks
                            ? `${totals.tracksConfigured}/${totals.totalClasses}`
                            : tx('No tracks assigned', 'لا توجد مسارات مخصصة')}
                    </div>
                </div>
            </div>
        </section>
    );

    const workspaceClassToolbar = myClasses.length > 0 ? (
        <div className="relative flex min-w-0 max-w-full items-center sm:max-w-[22rem]">
            <GraduationCap className="pointer-events-none absolute left-3 size-4 shrink-0 opacity-70" aria-hidden="true" />
            <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                aria-label="Select active class"
                className={`min-h-10 w-full min-w-0 appearance-none truncate rounded-xl py-1.5 pl-9 pr-9 text-xs font-black cursor-pointer ${styles.select}`}
            >
                {myClasses.map(c => (
                    <option key={c.clanId} value={c.clanId}>
                        [{c.tag}] {c.name}
                    </option>
                ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 size-4 shrink-0 opacity-70" aria-hidden="true" />
        </div>
    ) : null;

    const dashboardLinks = [
        { to: '/live-arena', label: tx('Live Arena', 'الساحة المباشرة'), icon: Gamepad2 },
        { to: '/leaderboard', label: tx('Rankings', 'المتصدرين'), icon: Award },
        { to: '/social', label: tx('Social Hub', 'السوشيال'), icon: Users }
    ];
    const actionClass = 'min-h-8 sm:min-h-9 items-center justify-center gap-1 sm:gap-1.5 rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs cursor-pointer whitespace-nowrap';

    return (
        <main className="flex-1 min-w-0 w-full flex flex-col gap-3 sm:gap-4">
            <header ref={mobileMenuRef} data-snake-wall="top" className={`relative z-30 flex items-center justify-between gap-2 sm:gap-3 rounded-2xl p-2.5 sm:p-3 ${styles.surfaceCard}`}>
                {/* Mobile Menu Trigger */}
                <button
                    type="button"
                    onClick={() => setMobileMenuOpen(prev => !prev)}
                    aria-expanded={mobileMenuOpen}
                    aria-label={tx('Menu', 'القائمة')}
                    className={`inline-flex sm:hidden ${actionClass} ${mobileMenuOpen ? styles.primaryBtn : styles.secondaryBtn}`}
                >
                    {mobileMenuOpen ? (
                        <X className="size-4 shrink-0" aria-hidden="true" />
                    ) : (
                        <Menu className="size-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{tx('Menu', 'القائمة')}</span>
                    {chatUnreadCount > 0 && !mobileMenuOpen && (
                        <span className={`rounded-full px-1.5 text-[10px] ${styles.pillDanger}`}>
                            {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                        </span>
                    )}
                </button>

                {/* Desktop Nav Links */}
                <nav aria-label={tx('Teacher dashboard links', 'روابط لوحة تحكم المدرس')} className="hidden sm:flex relative flex-wrap items-center gap-2">
                    {dashboardLinks.map(({ to, label, icon: Icon }) => (
                        <Link key={to} to={to} className={`inline-flex ${actionClass} ${styles.secondaryBtn}`}>
                            <Icon className="size-4 shrink-0" aria-hidden="true" />
                            {label}
                        </Link>
                    ))}
                </nav>

                {/* Right Controls (Desktop: full set, Mobile: role switch + notifications) */}
                <div className="relative flex items-center justify-end gap-1.5 sm:gap-2 ms-auto">
                    <DemoRoleSwitchButton variant="navbar-mobile" />
                    <button
                        type="button"
                        onClick={() => (isChatOpen ? closeChat() : openChat())}
                        aria-expanded={isChatOpen}
                        className={`hidden sm:inline-flex ${actionClass} ${isChatOpen ? styles.primaryBtn : styles.secondaryBtn}`}
                    >
                        <MessageSquare className="size-4 shrink-0" aria-hidden="true" />
                        {tx('Messages', 'الرسائل')}
                        {chatUnreadCount > 0 && (
                            <span className={`rounded-full px-1.5 text-[10px] ${styles.pillDanger}`}>
                                {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                            </span>
                        )}
                    </button>
                    <Link to="/profile" className={`hidden sm:inline-flex ${actionClass} ${styles.secondaryBtn}`}>
                        <User className="size-4 shrink-0" aria-hidden="true" />
                        {tx('Profile', 'الملف الشخصي')}
                    </Link>
                    <button
                        type="button"
                        onClick={() => {
                            onLogout();
                            navigate('/login', { replace: true });
                        }}
                        className={`hidden sm:inline-flex ${actionClass} ${styles.dangerBtn}`}
                    >
                        <LogOut className="size-4 shrink-0" aria-hidden="true" />
                        {tx('Log out', 'تسجيل الخروج')}
                    </button>
                    {/* Docked Buddy Header Trigger + Popover (prevents floating overlap over roster/cards) */}
                    <div ref={buddyPopoverRef} className="relative shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setMobileMenuOpen(false);
                                setBuddyMenuOpen(prev => !prev);
                            }}
                            aria-expanded={buddyMenuOpen}
                            aria-haspopup="dialog"
                            title={tx('Study Buddy', 'رفيقك')}
                            aria-label={tx('Study Buddy', 'رفيقك')}
                            className={`inline-flex min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 items-center justify-center gap-1.5 rounded-xl px-2 py-1 text-[11px] sm:text-xs cursor-pointer whitespace-nowrap ${buddyMenuOpen ? styles.primaryBtn : styles.secondaryBtn}`}
                        >
                            <BuddyAvatar avatar={user.avatar} size="xs" className="w-6 h-6" />
                            <span className="hidden md:inline font-black">{tx('Buddy', 'رفيقك')}</span>
                        </button>

                        {buddyMenuOpen && (
                            <div
                                role="dialog"
                                aria-label={tx('Buddy quick actions', 'إجراءات رفيقك السريعة')}
                                className={`absolute end-0 top-[calc(100%+0.5rem)] z-50 w-60 rounded-2xl p-3 space-y-2 ${
                                    styles.isBento
                                        ? 'bg-white text-black border-[2.5px] border-black shadow-[5px_5px_0px_#000]'
                                        : 'bg-[#141210] text-[#f5f3ec] border border-[#2f2a24] shadow-[0_12px_32px_rgba(0,0,0,0.65)]'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <BuddyAvatar avatar={user.avatar} size="xs" />
                                        <div className="min-w-0">
                                            <div className="text-xs font-black truncate">{tx('Study Buddy', 'رفيقك الدراسي')}</div>
                                            <div className={`text-[10px] font-semibold truncate ${styles.mutedText}`}>
                                                {tx('Docked in header', 'مثبّت في الشريط العلوي')}
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setBuddyMenuOpen(false)}
                                        aria-label={tx('Close Buddy menu', 'إغلاق قائمة رفيقك')}
                                        className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${styles.secondaryBtn}`}
                                    >
                                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                </div>

                                <div className="flex flex-col gap-1.5 pt-1">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setBuddyMenuOpen(false);
                                            openBuddyChat();
                                        }}
                                        className={`w-full min-h-11 px-3 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer ${styles.primaryBtn}`}
                                    >
                                        <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                                        <span>{tx('Chat with Buddy', 'دردشة مع رفيقك')}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setBuddyMenuOpen(false);
                                            navigate('/profile');
                                        }}
                                        className={`w-full min-h-11 px-3 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer ${styles.secondaryBtn}`}
                                    >
                                        <Palette className="w-4 h-4 shrink-0" aria-hidden="true" />
                                        <span>{tx('Customize Avatar', 'تعديل الأفاتار')}</span>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="shrink-0">
                        <NotificationCenter currentUser={user} />
                    </div>
                </div>

                {/* Mobile Dropdown Menu */}
                {mobileMenuOpen && (
                    <div
                        className={`sm:hidden absolute left-0 right-0 top-[calc(100%+0.5rem)] z-40 rounded-2xl p-2.5 flex flex-col gap-1.5 ${
                            styles.isBento
                                ? 'bg-white border-[2.5px] border-black shadow-[5px_5px_0px_#000]'
                                : 'bg-[#141210] border border-[#2f2a24] shadow-[0_12px_32px_rgba(0,0,0,0.65)]'
                        }`}
                    >
                        <div className="grid grid-cols-1 gap-1.5">
                            {dashboardLinks.map(({ to, label, icon: Icon }) => (
                                <Link
                                    key={to}
                                    to={to}
                                    onClick={() => setMobileMenuOpen(false)}
                                    className={`w-full min-h-10 px-3 py-2 rounded-xl text-xs font-black flex items-center gap-2.5 ${styles.secondaryBtn}`}
                                >
                                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                                    <span>{label}</span>
                                </Link>
                            ))}
                        </div>
                        <div className={`my-1 border-t ${styles.isBento ? 'border-black/15' : 'border-white/10'}`} />
                        <div className="grid grid-cols-1 gap-1.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setMobileMenuOpen(false);
                                    if (isChatOpen) closeChat();
                                    else openChat();
                                }}
                                className={`w-full min-h-10 px-3 py-2 rounded-xl text-xs font-black flex items-center justify-between gap-2 cursor-pointer ${isChatOpen ? styles.primaryBtn : styles.secondaryBtn}`}
                            >
                                <span className="flex items-center gap-2.5">
                                    <MessageSquare className="size-4 shrink-0" aria-hidden="true" />
                                    <span>{tx('Messages', 'الرسائل')}</span>
                                </span>
                                {chatUnreadCount > 0 && (
                                    <span className={`rounded-full px-1.5 text-[10px] ${styles.pillDanger}`}>
                                        {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                                    </span>
                                )}
                            </button>
                            <Link
                                to="/profile"
                                onClick={() => setMobileMenuOpen(false)}
                                className={`w-full min-h-10 px-3 py-2 rounded-xl text-xs font-black flex items-center gap-2.5 ${styles.secondaryBtn}`}
                            >
                                <User className="size-4 shrink-0" aria-hidden="true" />
                                <span>{tx('Profile', 'الملف الشخصي')}</span>
                            </Link>
                            <button
                                type="button"
                                onClick={() => {
                                    setMobileMenuOpen(false);
                                    onLogout();
                                    navigate('/login', { replace: true });
                                }}
                                className={`w-full min-h-10 px-3 py-2 rounded-xl text-xs font-black flex items-center gap-2.5 cursor-pointer ${styles.dangerBtn}`}
                            >
                                <LogOut className="size-4 shrink-0" aria-hidden="true" />
                                <span>{tx('Log out', 'تسجيل الخروج')}</span>
                            </button>
                        </div>
                    </div>
                )}
            </header>
            <AdaptiveBentoWorkspace
                scope="teacher"
                userId={user.userId}
                isBento={styles.isBento}
                modules={activeSection === 'sessions' ? teacherModules : teacherModules.filter(m => m.id !== 'sessions')}
                activeModuleId={activeSection === 'overview' ? null : activeSection}
                onActiveModuleChange={(nextId) =>
                    setActiveSection((nextId as TeacherSectionId | null) ?? 'overview')
                }
                mosaicHeaderSlot={mosaicHeaderBanner}
                workspaceToolbarSlot={workspaceClassToolbar}
            />
        </main>
    );
};

export default TeacherDashboard;





