import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    GraduationCap,
    Users,
    Compass,
    Copy,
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
    Check,
    CheckCircle2,
    XCircle,
    FileCode,
    FolderKanban,
    ArrowUpRight,
    BookOpen,
    AlertTriangle,
    Link2,
    Share2,
    KeyRound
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
import { useLanguage } from '../../context/LanguageContext';
import { useTeacherWorkspace } from '../../context/TeacherWorkspaceContext';
import { ClanEmblem } from '../social/ClassEmblem';
import { ClassCurriculumSection } from '../social/ClassCurriculumSection';
import { ClassAnalyticsLogsSection } from '../social/ClassAnalyticsLogsSection';
import { TeacherAiToolsSection } from '../social/TeacherAiToolsSection';
import { ClanChatSection } from '../social/ClassChatSection';
import PresentationLibraryManager from '../presentation/PresentationLibraryManager';
import Avatar from '../Avatar';
import TeacherBoardBrowser from './TeacherBoardBrowser';
import TeacherTrackQuizBrowser from './TeacherTrackQuizBrowser';
import { getTeacherThemeStyles, type TeacherSectionId } from './teacherTheme';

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
    onSelectQuiz
}) => {
    const navigate = useNavigate();
    const { theme } = useTheme();
    const styles = useMemo(() => getTeacherThemeStyles(theme), [theme]);
    const { showNotification } = useNotification();
    const { tx } = useLanguage();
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

    // Workspace Controls
    const [inviteQuery, setInviteQuery] = useState('');
    const [inviteResults, setInviteResults] = useState<UserData[]>([]);
    const [regeneratingLink, setRegeneratingLink] = useState(false);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const copiedTimerRef = useRef<number | null>(null);
    const [rosterSearch, setRosterSearch] = useState('');
    const [confirmKickUserId, setConfirmKickUserId] = useState<string | null>(null);
    const [classSearch, setClassSearch] = useState('');
    const [chatMessages, setChatMessages] = useState<ClanChatMessage[]>([]);
    const [chatDraftsByClass, setChatDraftsByClass] = useState<Record<string, string>>({});
    const [presetUploadTarget, setPresetUploadTarget] = useState<{ trackId: string; moduleId: string } | null>(null);
    const [presentationsVersion, setPresentationsVersion] = useState(0);

    const activeChatDraft = selectedClassId ? (chatDraftsByClass[selectedClassId] ?? '') : '';

    const setChatDraftForClass = useCallback((clanId: string, value: string) => {
        if (!clanId) return;
        setChatDraftsByClass(prev => (prev[clanId] === value ? prev : { ...prev, [clanId]: value }));
    }, []);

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

    const markCopied = useCallback((key: string) => {
        setCopiedKey(key);
        if (copiedTimerRef.current !== null) {
            window.clearTimeout(copiedTimerRef.current);
        }
        copiedTimerRef.current = window.setTimeout(() => {
            setCopiedKey(prev => (prev === key ? null : prev));
        }, 2000);
    }, []);

    useEffect(() => () => {
        if (copiedTimerRef.current !== null) {
            window.clearTimeout(copiedTimerRef.current);
        }
    }, []);

    const handleCopyInviteCode = useCallback(async (code?: string, key = 'active-code') => {
        if (!code) {
            showNotification('error', tx('Invite code unavailable', 'كود الدعوة غير متاح'));
            return;
        }
        try {
            await navigator.clipboard.writeText(code);
            markCopied(key);
            showNotification('success', tx('Join code copied!', 'تم نسخ كود الانضمام!'));
        } catch {
            showNotification('error', tx('Could not copy code', 'تعذر نسخ الكود'));
        }
    }, [markCopied, showNotification, tx]);

    const handleCopyInviteLink = useCallback(async (code?: string, key = 'active-link') => {
        const url = getInviteUrl(code);
        if (!url) {
            showNotification('error', tx('Invite link unavailable', 'رابط الدعوة غير متاح'));
            return;
        }
        try {
            await navigator.clipboard.writeText(url);
            markCopied(key);
            showNotification('success', tx('Class invite link copied!', 'تم نسخ رابط دعوة الفصل!'));
        } catch {
            showNotification('error', tx('Could not copy link', 'تعذر نسخ الرابط'));
        }
    }, [getInviteUrl, markCopied, showNotification, tx]);

    const handleShareInvite = useCallback(async (className: string, code?: string) => {
        const url = getInviteUrl(code);
        if (!url || !code) {
            showNotification('error', tx('Invite link unavailable', 'رابط الدعوة غير متاح'));
            return;
        }
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
                await navigator.share({
                    title: tx(`Join ${className}`, `انضم إلى ${className}`),
                    text: tx(`Join "${className}" using code ${code}`, `انضم إلى "${className}" باستخدام الكود ${code}`),
                    url
                });
                return;
            } catch (err) {
                if (err instanceof Error && err.name === 'AbortError') return;
            }
        }
        await handleCopyInviteLink(code, 'active-share');
    }, [getInviteUrl, handleCopyInviteLink, showNotification, tx]);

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
            showNotification('success', tx('New invite link generated!', 'تم إنشاء رابط دعوة جديد!'));
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Failed to regenerate invite link');
        } finally {
            setRegeneratingLink(false);
        }
    }, [isClassReady, syncedClan, setActiveClan, setMyClasses, showNotification, user.userId, tx]);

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
                showNotification('error', tx('Failed to search students', 'تعذر البحث عن الطلاب'));
            }
        }
    }, [inviteQuery, isClassReady, syncedClan, showNotification, tx]);

    const handleSendSiteInvite = useCallback(async (targetUserId: string) => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        try {
            await api.inviteToClan(targetClanId, targetUserId, user.userId);
            showNotification('success', tx('Class invitation sent!', 'تم إرسال دعوة الفصل!'));
            if (selectedClassIdRef.current === targetClanId) {
                setInviteResults(prev => prev.filter(u => u.userId !== targetUserId));
            }
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Failed to invite student');
        }
    }, [isClassReady, syncedClan, showNotification, user.userId, tx]);

    const handleJoinRequestDecision = useCallback(async (targetUserId: string, accept: boolean) => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        try {
            await api.handleJoinRequest(targetClanId, targetUserId, accept, user.userId);
            showNotification('success', accept ? tx('Student admitted to class!', 'تم قبول الطالب في الفصل!') : tx('Join request declined.', 'تم رفض طلب الانضمام.'));
            if (selectedClassIdRef.current === targetClanId) {
                await loadActiveClan(targetClanId, true);
            }
            await loadMyClasses(selectedClassIdRef.current || targetClanId);
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Failed to update join request');
        }
    }, [isClassReady, syncedClan, loadActiveClan, loadMyClasses, showNotification, user.userId, tx]);

    const handleRoleChange = useCallback(async (targetUserId: string, newRole: 'elder' | 'member') => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        try {
            await api.updateMemberRole(targetClanId, targetUserId, newRole, user.userId);
            showNotification('success', newRole === 'elder' ? tx('Promoted to Class Assistant!', 'تمت الترقية إلى مساعد فصل!') : tx('Changed role to Student.', 'تم التغيير إلى طالب.'));
            if (selectedClassIdRef.current === targetClanId) {
                await loadActiveClan(targetClanId, true);
            }
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Failed to update role');
        }
    }, [isClassReady, syncedClan, loadActiveClan, showNotification, user.userId, tx]);

    const handleRemoveMember = useCallback(async (targetUserId: string) => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        try {
            await api.kickMember(targetClanId, targetUserId, user.userId);
            setConfirmKickUserId(null);
            showNotification('success', tx('Student removed from class.', 'تم إزالة الطالب من الفصل.'));
            if (selectedClassIdRef.current === targetClanId) {
                await loadActiveClan(targetClanId, true);
            }
            await loadMyClasses(selectedClassIdRef.current || targetClanId);
        } catch (err) {
            showNotification('error', err instanceof Error ? err.message : 'Failed to remove student');
        }
    }, [isClassReady, syncedClan, loadActiveClan, loadMyClasses, showNotification, user.userId, tx]);

    const handleSendChat = useCallback(async (content: string) => {
        if (!isClassReady || !syncedClan) return;
        const targetClanId = syncedClan.clanId;
        await api.sendClanMessage(targetClanId, content, user.userId);
        const fresh = await api.getClanMessages(targetClanId, user.userId);
        if (selectedClassIdRef.current === targetClanId) {
            setChatMessages(fresh);
        }
    }, [isClassReady, syncedClan, user.userId]);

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

    // Derived KPIs & Lists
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

    const renderClassLoadErrorCard = useCallback(() => {
        const classLabel = selectedClassSummary
            ? `[${selectedClassSummary.tag}] ${selectedClassSummary.name}`
            : tx('the selected class', 'الفصل المحدد');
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
        <div className={`p-6 sm:p-10 rounded-[1.75rem] text-center space-y-4 ${styles.surfaceCard}`}>
            <GraduationCap className={`w-12 h-12 mx-auto ${styles.isBento ? 'text-black' : 'text-[#bef264]'}`} />
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">{tx('No Classes Assigned Yet', 'لا توجد فصول مخصصة بعد')}</h2>
            <p className={`text-sm max-w-md mx-auto font-medium ${styles.mutedText}`}>
                {contextMessage}
            </p>
            <button
                type="button"
                onClick={() => setActiveSection('board_studio')}
                className={`min-h-11 px-6 py-3 rounded-2xl text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer ${styles.primaryBtn}`}
            >
                <MonitorPlay className="w-4 h-4" />
                <span>{tx('Open Practice Mode Board', 'فتح السبورة بوضع التدريب')}</span>
            </button>
        </div>
    ), [styles, setActiveSection, tx]);

    const renderLoadingCard = () => (
        <div className={`py-14 text-center rounded-[1.75rem] ${styles.surfaceCard}`}>
            <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-[#bef264] mx-auto" />
        </div>
    );

    const renderClassCard = useCallback((cls: ClassSummary) => {
        const assignedTrack = cls.trackId ? trackMap.get(cls.trackId) : undefined;
        const studentsCount = Math.max(0, (cls.memberCount || 1) - 1);
        const totalSessions = assignedTrack?.modules?.length || 0;
        const isSelected = cls.clanId === selectedClassId;

        return (
            <div
                key={cls.clanId}
                className={`p-5 rounded-[1.5rem] space-y-4 transition-all ${styles.surfaceCard} ${
                    isSelected && !styles.isBento ? 'ring-2 ring-[#bef264]/45' : ''
                }`}
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <ClanEmblem logo={cls.logo} tag={cls.tag} name={cls.name} size="md" />
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-black ${styles.pillPrimary}`}>
                                    [{cls.tag}]
                                </span>
                                {assignedTrack ? (
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black truncate max-w-[180px] ${styles.pillSuccess}`}>
                                        {assignedTrack.icon || '🗺️'} {assignedTrack.title}
                                    </span>
                                ) : (
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${styles.pillWarning}`}>
                                        {tx('No track assigned', 'بدون مسار')}
                                    </span>
                                )}
                            </div>
                            <h3 className="text-base sm:text-lg font-black truncate mt-1">{cls.name}</h3>
                        </div>
                    </div>

                    {cls.inviteCode && (
                        <button
                            type="button"
                            onClick={() => void handleCopyInviteLink(cls.inviteCode, `card-${cls.clanId}`)}
                            className={`min-h-9 px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1.5 shrink-0 cursor-pointer ${styles.secondaryBtn}`}
                            title={tx(`Copy join link (Code: ${cls.inviteCode})`, `نسخ رابط الانضمام (الكود: ${cls.inviteCode})`)}
                        >
                            {copiedKey === `card-${cls.clanId}` ? (
                                <>
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                    <span>{tx('Copied', 'تم النسخ')}</span>
                                </>
                            ) : (
                                <>
                                    <Link2 className="w-3.5 h-3.5" />
                                    <span>{tx('Copy Link', 'نسخ الرابط')}</span>
                                </>
                            )}
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                    <div className={`p-2 rounded-xl ${styles.subtleBox}`}>
                        <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('Students', 'الطلاب')}</div>
                        <div className="text-sm font-black">{studentsCount}</div>
                    </div>
                    <div className={`p-2 rounded-xl ${styles.subtleBox}`}>
                        <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('Finished', 'المكتمل')}</div>
                        <div className={`text-sm font-black ${styles.isBento ? '' : 'text-[#bef264]'}`}>
                            {cls.finishedSessionsCount}{totalSessions > 0 ? `/${totalSessions}` : ''}
                        </div>
                    </div>
                    <div className={`p-2 rounded-xl ${styles.subtleBox}`}>
                        <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('Access', 'الانضمام')}</div>
                        <div className="text-sm font-black">
                            {cls.isPublic ? tx('Public', 'عام') : tx('Invite', 'بدعوة')}
                        </div>
                    </div>
                </div>

                <div className="space-y-2">
                    <button
                        type="button"
                        onClick={() => openClassSection(cls.clanId, 'sessions')}
                        className={`w-full min-h-10 py-2 px-3 rounded-xl text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer ${styles.primaryBtn}`}
                    >
                        <Compass className="w-3.5 h-3.5 shrink-0" />
                        <span>{tx('Open Sessions', 'فتح الحصص')}</span>
                    </button>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <button
                            type="button"
                            onClick={() => openClassSection(cls.clanId, 'students')}
                            className={`min-h-9 py-1.5 px-2 rounded-xl text-[11px] flex items-center justify-center gap-1 cursor-pointer ${styles.secondaryBtn}`}
                        >
                            <UserPlus className="w-3.5 h-3.5 shrink-0" />
                            <span>{tx('Students', 'الطلاب')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => openClassSection(cls.clanId, 'chat')}
                            className={`min-h-9 py-1.5 px-2 rounded-xl text-[11px] flex items-center justify-center gap-1 cursor-pointer ${styles.secondaryBtn}`}
                        >
                            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{tx('Chat', 'المحادثة')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => openClassSection(cls.clanId, 'analytics')}
                            className={`min-h-9 py-1.5 px-2 rounded-xl text-[11px] flex items-center justify-center gap-1 cursor-pointer ${styles.secondaryBtn}`}
                        >
                            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                            <span>{tx('Analytics', 'التحليلات')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => openClassSection(cls.clanId, 'ai_studio')}
                            className={`min-h-9 py-1.5 px-2 rounded-xl text-[11px] flex items-center justify-center gap-1 cursor-pointer ${styles.secondaryBtn}`}
                        >
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>{tx('AI Studio', 'الذكاء')}</span>
                        </button>
                    </div>
                </div>
            </div>
        );
    }, [trackMap, selectedClassId, styles, copiedKey, handleCopyInviteLink, openClassSection, tx]);

    const sectionMeta: Record<TeacherSectionId, { title: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }> = {
        overview: {
            title: tx('Overview', 'نظرة عامة'),
            subtitle: tx('Your classes and quick teaching tools.', 'فصولك وأدوات التدريس السريعة.'),
            icon: GraduationCap
        },
        my_classes: {
            title: tx('My Classes', 'فصولي'),
            subtitle: tx('Switch active cohorts and copy join links.', 'التبديل بين الفصول ونسخ روابط الدعوة.'),
            icon: GraduationCap
        },
        board_studio: {
            title: tx('Teaching Board', 'سبورة الشرح'),
            subtitle: myClasses.length === 0
                ? tx('Practice mode — present slides and annotate live.', 'وضع التدريب — اعرض الشرائح واشرح مباشرة.')
                : tx('Present motion slides and annotate live.', 'اعرض الشرائح التفاعلية واشرح مباشرة.'),
            icon: MonitorPlay
        },
        sessions: {
            title: tx('Class Sessions', 'حصص الفصل'),
            subtitle: tx('Deliver ordered modules and unlock student homework.', 'تقديم الوحدات بالترتيب وفتح الواجبات للطلاب.'),
            icon: Compass
        },
        students: {
            title: tx('Students & Invites', 'الطلاب والدعوات'),
            subtitle: tx('Share join links, approve requests, and manage your roster.', 'مشاركة روابط الانضمام وقبول الطلبات وإدارة القائمة.'),
            icon: Users
        },
        chat: {
            title: tx('Class Chat', 'محادثة الفصل'),
            subtitle: tx('Post announcements and chat with your students live.', 'إرسال الإعلانات والتواصل المباشر مع طلابك.'),
            icon: MessageCircle
        },
        analytics: {
            title: tx('Analytics & Logs', 'التحليلات والسجلات'),
            subtitle: tx('Track student mastery, weak topics, and homework.', 'متابعة مستوى الطلاب ونقاط الضعف والواجبات.'),
            icon: BarChart3
        },
        ai_studio: {
            title: tx('AI Studio', 'استوديو الذكاء'),
            subtitle: tx('Generate quizzes from slides and coach weak topics.', 'إنشاء كويزات من الشرائح ودعم نقاط الضعف.'),
            icon: Sparkles
        },
        presentations: {
            title: tx('Slides & JSON', 'العروض التقديمية'),
            subtitle: tx('Upload slide decks and attach them to sessions.', 'رفع العروض التقديمية وربطها بالحصص.'),
            icon: FileCode
        },
        library: {
            title: tx('Quiz Library', 'مكتبة الكويزات'),
            subtitle: tx('Browse curriculum tracks and preview any quiz.', 'تصفح المسارات ومعاينة أي اختبار قبل إرساله.'),
            icon: BookOpen
        }
    };

    const isTeachingHub =
        activeSection === 'overview' ||
        activeSection === 'my_classes' ||
        activeSection === 'board_studio' ||
        activeSection === 'sessions';
    const isMaterialsHub = activeSection === 'ai_studio' || activeSection === 'presentations' || activeSection === 'library';
    const isClassScopedSection = activeSection === 'sessions' || activeSection === 'students' || activeSection === 'chat' || activeSection === 'analytics' || activeSection === 'ai_studio';

    type HubTab = { id: TeacherSectionId; match?: TeacherSectionId[]; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number };

    const teachingHubTabs: HubTab[] = [
        { id: 'overview', match: ['overview', 'my_classes'], label: tx('Overview & Classes', 'نظرة عامة وفصولي'), icon: GraduationCap, badge: myClasses.length > 0 ? myClasses.length : undefined },
        { id: 'board_studio', label: tx('Teaching Board', 'سبورة الشرح'), icon: MonitorPlay },
        { id: 'sessions', label: tx('Sessions', 'الحصص'), icon: Compass }
    ];

    const materialsHubTabs: HubTab[] = [
        { id: 'ai_studio', label: tx('AI Studio', 'استوديو الذكاء'), icon: Sparkles },
        { id: 'presentations', label: tx('Slides', 'العروض'), icon: FileCode },
        { id: 'library', label: tx('Quiz Library', 'مكتبة الكويزات'), icon: BookOpen }
    ];

    const currentHeader = isTeachingHub
        ? {
            title: tx('Teaching Hub', 'مركز التدريس'),
            subtitle: sectionMeta[activeSection].subtitle,
            icon: GraduationCap
        }
        : isMaterialsHub
            ? {
                title: tx('Materials', 'المحتوى'),
                subtitle: sectionMeta[activeSection].subtitle,
                icon: FolderKanban
            }
            : (sectionMeta[activeSection] || sectionMeta.overview);
    const CurrentHeaderIcon = currentHeader.icon;
    const hasAssignedTracks = totals.totalClasses > 0 && totals.tracksConfigured > 0;

    return (
        <main className="flex-1 min-w-0 w-full flex flex-col gap-4">
            {/* Compact Section Header */}
            <div className={`px-4 py-3.5 sm:px-5 sm:py-4 rounded-[1.5rem] space-y-3 ${styles.sectionHeaderCard}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${styles.pillPrimary}`}>
                            <CurrentHeaderIcon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-base sm:text-lg font-black tracking-tight truncate">
                                    {currentHeader.title}
                                </h1>
                                {myClasses.length > 1 && isClassScopedSection && (
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${styles.pillNeutral}`}>
                                        {myClasses.length} {tx('Classes', 'فصول')}
                                    </span>
                                )}
                                {myClasses.length === 1 && selectedClassSummary && isClassScopedSection && (
                                    <span
                                        title={selectedClassSummary.name}
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-black truncate max-w-[200px] ${styles.pillSuccess}`}
                                    >
                                        [{selectedClassSummary.tag}] {selectedClassSummary.name}
                                    </span>
                                )}
                                {myClasses.length === 0 && activeSection === 'board_studio' && (
                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${styles.pillWarning}`}>
                                        {tx('Practice mode', 'وضع التدريب')}
                                    </span>
                                )}
                            </div>
                            <p className={`text-xs font-medium truncate ${styles.mutedText}`}>
                                {currentHeader.subtitle}
                            </p>
                        </div>
                    </div>

                    {(activeSection === 'board_studio' || activeSection === 'presentations' || activeSection === 'ai_studio') && (
                        <button
                            type="button"
                            onClick={() => navigate(activeSection === 'ai_studio' ? '/admin/json-studio' : '/admin/json-studio?type=presentation')}
                            className={`min-h-10 px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${styles.secondaryBtn}`}
                        >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{tx('AI JSON Studio', 'استوديو JSON')}</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                {/* Inline Multi-Class Switcher Strip (1-click switch across all teacher classes) */}
                {isClassScopedSection && myClasses.length > 1 && (
                    <div className={`pt-2.5 border-t space-y-1.5 ${styles.divider}`}>
                        <div className={`text-[10px] font-black uppercase tracking-wider ${styles.mutedText}`}>
                            {tx('Switch Class', 'التبديل بين الفصول')}
                        </div>
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                            {myClasses.map(cls => {
                                const active = cls.clanId === selectedClassId;
                                const studentCount = Math.max(0, (cls.memberCount || 1) - 1);
                                return (
                                    <button
                                        key={cls.clanId}
                                        type="button"
                                        onClick={() => setSelectedClassId(cls.clanId)}
                                        title={`[${cls.tag}] ${cls.name}`}
                                        aria-pressed={active}
                                        className={`min-h-9 px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all max-w-[240px] ${
                                            active ? styles.navItemActive : styles.secondaryBtn
                                        }`}
                                    >
                                        <span className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-black shrink-0 ${
                                            active ? styles.navBadgeActive : styles.pillPrimary
                                        }`}>
                                            {cls.tag}
                                        </span>
                                        <span className="truncate font-bold">{cls.name}</span>
                                        <span className="text-[10px] font-black shrink-0 opacity-75">
                                            · {studentCount}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Unified In-Page Tabs for Teaching Hub or Materials */}
                {(isTeachingHub || isMaterialsHub) && (
                    <div
                        role="tablist"
                        aria-label={isTeachingHub ? tx('Teaching hub tabs', 'تبويبات مركز التدريس') : tx('Materials tabs', 'تبويبات المحتوى')}
                        className={`flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-2.5 border-t ${styles.divider}`}
                    >
                        {(isTeachingHub ? teachingHubTabs : materialsHubTabs).map(tab => {
                            const TabIcon = tab.icon;
                            const active = tab.match ? tab.match.includes(activeSection) : activeSection === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setActiveSection(tab.id)}
                                    className={`min-h-10 px-3.5 py-2 rounded-xl text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                                        active ? styles.navItemActive : styles.navItemIdle
                                    }`}
                                >
                                    <TabIcon className="w-4 h-4 shrink-0" />
                                    <span>{tab.label}</span>
                                    {tab.badge !== undefined && (
                                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                                            active ? styles.navBadgeActive : styles.pillNeutral
                                        }`}>
                                            {tab.badge}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* OVERVIEW & MY CLASSES (Teaching Hub default tab) */}
            {(activeSection === 'overview' || activeSection === 'my_classes') && (
                <div className="space-y-4">
                    {/* Minimal Greeting + 4 Clean KPI Tiles */}
                    <section className={`rounded-[1.5rem] p-4 sm:p-6 ${styles.heroBanner}`}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                                <h2 className="text-xl sm:text-2xl font-black tracking-tight [overflow-wrap:anywhere]">
                                    {tx(`Welcome back, ${user.name}`, `أهلاً بعودتك، ${user.name}`)}
                                </h2>
                                <p className={`text-xs sm:text-sm font-medium mt-0.5 ${styles.mutedText}`}>
                                    {myClasses.length === 0
                                        ? tx('Practice mode is ready on the Teaching Board.', 'وضع التدريب جاهز على سبورة الشرح.')
                                        : selectedClassSummary
                                            ? tx(`Active class: [${selectedClassSummary.tag}] ${selectedClassSummary.name}`, `الفصل النشط: [${selectedClassSummary.tag}] ${selectedClassSummary.name}`)
                                            : tx('Select a class from the sidebar to get started.', 'اختر فصلاً من القائمة الجانبية للبدء.')}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveSection('board_studio')}
                                className={`min-h-11 px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer shrink-0 ${styles.primaryBtn}`}
                            >
                                <MonitorPlay className="w-4 h-4" />
                                <span>{tx('Launch Board', 'فتح السبورة')}</span>
                            </button>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 mt-4">
                            <div className={`px-3.5 py-2.5 rounded-2xl ${styles.kpiTile('neutral')}`}>
                                <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('My Classes', 'فصولي')}</div>
                                <div className="text-xl font-black">{totals.totalClasses}</div>
                            </div>
                            <div className={`px-3.5 py-2.5 rounded-2xl ${styles.kpiTile('indigo')}`}>
                                <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('Students', 'الطلاب')}</div>
                                <div className="text-xl font-black">{totals.totalStudents}</div>
                            </div>
                            <div className={`px-3.5 py-2.5 rounded-2xl ${styles.kpiTile('emerald')}`}>
                                <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('Sessions Done', 'الحصص المكتملة')}</div>
                                <div className="text-xl font-black">{totals.finishedSessions}</div>
                            </div>
                            <div className={`px-3.5 py-2.5 rounded-2xl ${styles.kpiTile('amber')}`}>
                                <div className={`text-[10px] font-black uppercase ${styles.mutedText}`}>{tx('Active Tracks', 'المسارات النشطة')}</div>
                                <div className={hasAssignedTracks ? 'text-xl font-black' : 'text-sm font-black leading-snug mt-0.5'}>
                                    {hasAssignedTracks
                                        ? `${totals.tracksConfigured}/${totals.totalClasses}`
                                        : tx('No tracks assigned', 'لا توجد مسارات مخصصة')}
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Minimal 4-Button Quick Actions */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {[
                            { id: 'board_studio' as TeacherSectionId, label: tx('Teaching Board', 'سبورة الشرح'), sub: myClasses.length === 0 ? tx('Practice mode', 'وضع التدريب') : tx('Live slides', 'شرائح مباشرة'), icon: MonitorPlay },
                            { id: 'students' as TeacherSectionId, label: tx('Students', 'الطلاب'), sub: tx('Roster & invites', 'القائمة والدعوات'), icon: Users },
                            { id: 'chat' as TeacherSectionId, label: tx('Class Chat', 'محادثة الفصل'), sub: tx('Live messages', 'رسائل مباشرة'), icon: MessageCircle },
                            { id: 'ai_studio' as TeacherSectionId, label: tx('AI Studio', 'استوديو الذكاء'), sub: tx('Generate quizzes', 'إنشاء اختبارات'), icon: Sparkles }
                        ].map(item => {
                            const Icon = item.icon;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => setActiveSection(item.id)}
                                    className={`p-3.5 rounded-2xl text-start flex items-center gap-3 cursor-pointer transition-transform hover:-translate-y-0.5 active:scale-[0.99] ${styles.surfaceCard}`}
                                >
                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${styles.pillPrimary}`}>
                                        <Icon className="w-4.5 h-4.5" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-xs font-black truncate">{item.label}</div>
                                        <div className={`text-[11px] font-semibold truncate ${styles.mutedText}`}>{item.sub}</div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Assigned Classes Grid with Inline Search */}
                    <section className="space-y-3">
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-2">
                                <h2 className="text-sm font-black uppercase tracking-wider">
                                    {tx('Assigned Classes', 'الفصول المخصصة')}
                                </h2>
                                {myClasses.length > 0 && (
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${styles.pillNeutral}`}>
                                        {myClasses.length}
                                    </span>
                                )}
                            </div>
                            {myClasses.length > 1 && (
                                <div className="relative w-full sm:w-64">
                                    <Search className={`w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${styles.mutedText}`} />
                                    <input
                                        type="text"
                                        value={classSearch}
                                        onChange={e => setClassSearch(e.target.value)}
                                        placeholder={tx('Search classes...', 'ابحث عن فصل...')}
                                        className={`w-full ps-10 pe-4 py-2 rounded-xl text-xs font-bold ${styles.input}`}
                                    />
                                </div>
                            )}
                        </div>
                        {loadingClasses ? (
                            renderLoadingCard()
                        ) : myClasses.length === 0 ? (
                            renderEmptyNoClassesCard(tx('Once an Administrator assigns you a class, it will appear here. Meanwhile, you can practice on the Teaching Board.', 'بمجرد تعيين فصل لك من الإدارة سيظهر هنا. يمكنك التدرب على سبورة الشرح في الوقت الحالي.'))
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {filteredClasses.map(cls => renderClassCard(cls))}
                            </div>
                        )}
                    </section>
                </div>
            )}

            {/* SESSIONS */}
            {activeSection === 'sessions' && (
                myClasses.length === 0 ? (
                    renderEmptyNoClassesCard(tx('Once an Administrator assigns you a class, its curriculum sessions and homework will appear here.', 'بمجرد تعيين فصل لك ستظهر حصص المنهج والواجبات هنا.'))
                ) : activeClanError ? (
                    renderClassLoadErrorCard()
                ) : loadingActiveClan || !syncedClan ? (
                    renderLoadingCard()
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
            )}

            {/* TEACHING BOARD */}
            {activeSection === 'board_studio' && (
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
            )}

            {/* STUDENTS & INVITES */}
            {activeSection === 'students' && (
                myClasses.length === 0 ? (
                    renderEmptyNoClassesCard(tx('Once an Administrator assigns you a class, you can share invite links and manage your roster here.', 'بمجرد تعيين فصل لك يمكنك مشاركة روابط الدعوة وإدارة قائمة الطلاب هنا.'))
                ) : activeClanError ? (
                    renderClassLoadErrorCard()
                ) : loadingActiveClan || !syncedClan ? (
                    renderLoadingCard()
                ) : (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                            <div className={`p-5 rounded-[1.5rem] space-y-4 ${styles.surfaceCard}`}>
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div>
                                        <h2 className="text-sm font-black uppercase tracking-wider">{tx('Class Invite & Join Code', 'دعوة الفصل وكود الانضمام')}</h2>
                                        <p className={`text-xs font-medium mt-0.5 ${styles.mutedText}`}>
                                            {tx('Share the short code or direct link so students can join immediately.', 'شارك الكود المختصر أو الرابط المباشر لينضم الطلاب فوراً.')}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={regeneratingLink || !isClassReady}
                                        onClick={() => void handleRegenerateInvite()}
                                        className={`min-h-9 px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${styles.secondaryBtn}`}
                                        title={tx('Generate a fresh invite code', 'توليد كود جديد')}
                                    >
                                        <RefreshCw className={`w-3.5 h-3.5 ${regeneratingLink ? 'animate-spin' : ''}`} />
                                        <span>{tx('New Code', 'كود جديد')}</span>
                                    </button>
                                </div>

                                {/* Clean Join Code Box */}
                                <div className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 flex-wrap ${styles.subtleBox}`}>
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${styles.pillPrimary}`}>
                                            <KeyRound className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className={`text-[10px] font-black uppercase tracking-wider ${styles.mutedText}`}>
                                                {tx('Join Code', 'كود الانضمام')}
                                            </div>
                                            <div className="font-mono text-base sm:text-lg font-black tracking-[0.2em] select-all truncate">
                                                {syncedClan.inviteCode || '------'}
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={!isClassReady || !syncedClan.inviteCode}
                                        onClick={() => void handleCopyInviteCode(syncedClan.inviteCode, 'active-code')}
                                        className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50 ${styles.secondaryBtn}`}
                                    >
                                        {copiedKey === 'active-code' ? (
                                            <>
                                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                                                <span>{tx('Copied', 'تم النسخ')}</span>
                                            </>
                                        ) : (
                                            <>
                                                <Copy className="w-3.5 h-3.5" />
                                                <span>{tx('Copy Code', 'نسخ الكود')}</span>
                                            </>
                                        )}
                                    </button>
                                </div>

                                {/* Clean Direct Link Bar + Copy & Share */}
                                <div className={`p-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${styles.subtleBox}`}>
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <Link2 className={`w-4 h-4 shrink-0 ${styles.mutedText}`} />
                                        <div className="min-w-0">
                                            <div className={`text-[10px] font-black uppercase tracking-wider ${styles.mutedText}`}>
                                                {tx('Direct Join Link', 'رابط الانضمام المباشر')}
                                            </div>
                                            <div
                                                title={getInviteUrl(syncedClan.inviteCode)}
                                                className="text-xs font-semibold truncate"
                                            >
                                                {syncedClan.inviteCode ? `/classes/join/${syncedClan.inviteCode}` : tx('Unavailable', 'غير متاح')}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            type="button"
                                            disabled={!isClassReady || !syncedClan.inviteCode}
                                            onClick={() => void handleCopyInviteLink(syncedClan.inviteCode, 'active-link')}
                                            className={`min-h-10 px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${styles.primaryBtn}`}
                                        >
                                            {copiedKey === 'active-link' ? (
                                                <>
                                                    <Check className="w-3.5 h-3.5" />
                                                    <span>{tx('Copied!', 'تم النسخ!')}</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Copy className="w-3.5 h-3.5" />
                                                    <span>{tx('Copy Link', 'نسخ الرابط')}</span>
                                                </>
                                            )}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={!isClassReady || !syncedClan.inviteCode}
                                            onClick={() => void handleShareInvite(syncedClan.name, syncedClan.inviteCode)}
                                            className={`min-h-10 px-3 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${styles.secondaryBtn}`}
                                            title={tx('Share invite', 'مشاركة الدعوة')}
                                        >
                                            <Share2 className="w-3.5 h-3.5" />
                                            <span className="hidden sm:inline">{tx('Share', 'مشاركة')}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className={`p-5 rounded-[1.5rem] space-y-3 ${styles.surfaceCard}`}>
                                <h2 className="text-sm font-black uppercase tracking-wider">{tx('Invite Registered Students', 'دعوة طالب مسجل')}</h2>
                                <div className="flex gap-2">
                                    <input
                                        value={inviteQuery}
                                        disabled={!isClassReady}
                                        onChange={e => setInviteQuery(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && void handleInviteSearch()}
                                        placeholder={tx('Search by name or email...', 'ابحث بالاسم أو البريد...')}
                                        className={`flex-1 px-4 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50 ${styles.input}`}
                                    />
                                    <button
                                        type="button"
                                        disabled={!isClassReady}
                                        onClick={() => void handleInviteSearch()}
                                        className={`min-h-10 px-4 py-2 rounded-xl text-xs uppercase cursor-pointer shrink-0 disabled:opacity-50 ${styles.primaryBtn}`}
                                    >
                                        {tx('Search', 'بحث')}
                                    </button>
                                </div>
                                {inviteResults.length > 0 && (
                                    <div className="space-y-2 max-h-48 overflow-y-auto pe-1">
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
                                                    {tx('Invite', 'دعوة')}
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {(syncedClan.activeJoinRequests?.length || 0) > 0 && (
                            <div className={`p-5 rounded-[1.5rem] space-y-3 ${styles.surfaceCard}`}>
                                <h2 className="text-sm font-black uppercase tracking-wider">
                                    {tx('Pending Join Requests', 'طلبات الانضمام المعلقة')} ({syncedClan.activeJoinRequests?.length})
                                </h2>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {syncedClan.activeJoinRequests?.map(req => (
                                        <div key={req.userId} className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 ${styles.subtleBox}`}>
                                            <div className="min-w-0">
                                                <div className="font-black text-sm truncate">{req.userId}</div>
                                                <div className={`text-[11px] font-semibold ${styles.mutedText}`}>
                                                    {new Date(req.createdAt).toLocaleDateString()}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <button
                                                    type="button"
                                                    disabled={!isClassReady}
                                                    onClick={() => void handleJoinRequestDecision(req.userId, true)}
                                                    className={`min-h-9 px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50 ${styles.successBtn}`}
                                                >
                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                    <span>{tx('Approve', 'قبول')}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={!isClassReady}
                                                    onClick={() => void handleJoinRequestDecision(req.userId, false)}
                                                    className={`min-h-9 px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50 ${styles.dangerBtn}`}
                                                >
                                                    <XCircle className="w-3.5 h-3.5" />
                                                    <span>{tx('Decline', 'رفض')}</span>
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className={`p-5 rounded-[1.5rem] space-y-4 ${styles.surfaceCard}`}>
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <h2 className="text-sm font-black uppercase tracking-wider">
                                    {tx('Class Roster', 'قائمة الفصل')} ({syncedClan.members.length})
                                </h2>
                                <div className="relative w-full sm:w-64">
                                    <Search className={`w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 ${styles.mutedText}`} />
                                    <input
                                        value={rosterSearch}
                                        onChange={e => setRosterSearch(e.target.value)}
                                        placeholder={tx('Filter members...', 'تصفية الأعضاء...')}
                                        className={`w-full ps-8 pe-3 py-2 rounded-xl text-xs font-bold ${styles.input}`}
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
                                                            {isLeaderRow ? tx('Teacher', 'مدرس') : m.role === 'elder' ? tx('Assistant', 'مساعد') : tx('Student', 'طالب')}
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
                                                        className={`min-h-9 px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50 ${styles.secondaryBtn}`}
                                                    >
                                                        {m.role === 'elder' ? (
                                                            <>
                                                                <ArrowDownCircle className="w-3.5 h-3.5" />
                                                                <span>{tx('Set Student', 'تحويل لطالب')}</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <ArrowUpCircle className="w-3.5 h-3.5" />
                                                                <span>{tx('Make Assistant', 'تعيين مساعد')}</span>
                                                            </>
                                                        )}
                                                    </button>

                                                    {isConfirmingKick ? (
                                                        <div className="flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                disabled={!isClassReady}
                                                                onClick={() => void handleRemoveMember(m.userId)}
                                                                className={`min-h-9 px-2.5 py-1.5 rounded-xl text-[11px] cursor-pointer disabled:opacity-50 ${styles.dangerBtn}`}
                                                            >
                                                                {tx('Confirm', 'تأكيد')}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setConfirmKickUserId(null)}
                                                                className={`min-h-9 px-2.5 py-1.5 rounded-xl text-[11px] cursor-pointer ${styles.secondaryBtn}`}
                                                            >
                                                                {tx('Cancel', 'إلغاء')}
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            disabled={!isClassReady}
                                                            onClick={() => setConfirmKickUserId(m.userId)}
                                                            className={`min-h-9 min-w-9 p-1.5 rounded-xl inline-flex items-center justify-center cursor-pointer disabled:opacity-50 ${styles.dangerBtn}`}
                                                            title={tx('Remove from class', 'إزالة من الفصل')}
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
            )}

            {/* CLASS CHAT */}
            {activeSection === 'chat' && (
                myClasses.length === 0 ? (
                    renderEmptyNoClassesCard(tx('Once an Administrator assigns you a class, you can chat with students here.', 'بمجرد تعيين فصل لك يمكنك التحدث مع الطلاب هنا.'))
                ) : activeClanError ? (
                    renderClassLoadErrorCard()
                ) : loadingActiveClan || !syncedClan ? (
                    renderLoadingCard()
                ) : (
                    <ClanChatSection
                        clan={syncedClan}
                        currentUser={user}
                        messages={chatMessages}
                        draft={activeChatDraft}
                        onDraftChange={(val) => setChatDraftForClass(syncedClan.clanId, val)}
                        disabled={!isClassReady}
                        availableClasses={myClasses}
                        onSelectClass={setSelectedClassId}
                        onSendMessage={handleSendChat}
                        onEditMessage={handleEditChat}
                        onDeleteMessage={handleDeleteChat}
                        isLeader={true}
                        isElder={true}
                        isBento={styles.isBento}
                        onMarkAsRead={() => {}}
                    />
                )
            )}

            {/* ANALYTICS */}
            {activeSection === 'analytics' && (
                myClasses.length === 0 ? (
                    renderEmptyNoClassesCard(tx('Once an Administrator assigns you a class, cohort analytics and student logs will appear here.', 'بمجرد تعيين فصل لك ستظهر تحليلات الفصل وسجلات الطلاب هنا.'))
                ) : activeClanError ? (
                    renderClassLoadErrorCard()
                ) : loadingActiveClan || !syncedClan ? (
                    renderLoadingCard()
                ) : (
                    <ClassAnalyticsLogsSection
                        key={syncedClan.clanId}
                        clan={syncedClan}
                        user={user}
                        onOpenAiCoach={() => setActiveSection('ai_studio')}
                    />
                )
            )}

            {/* AI STUDIO */}
            {activeSection === 'ai_studio' && (
                myClasses.length === 0 ? (
                    renderEmptyNoClassesCard(tx('Once an Administrator assigns you a class, you can generate quizzes from slides and run AI coaching here.', 'بمجرد تعيين فصل لك يمكنك إنشاء اختبارات من الشرائح هنا.'))
                ) : activeClanError ? (
                    renderClassLoadErrorCard()
                ) : loadingActiveClan || !syncedClan ? (
                    renderLoadingCard()
                ) : (
                    <TeacherAiToolsSection
                        key={syncedClan.clanId}
                        clan={syncedClan}
                        user={user}
                        onQuizPublished={() => loadActiveClan(syncedClan.clanId, true)}
                    />
                )
            )}

            {/* PRESENTATIONS & SLIDES */}
            {activeSection === 'presentations' && (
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
            )}

            {/* TRACKS & QUIZ LIBRARY */}
            {activeSection === 'library' && (
                <TeacherTrackQuizBrowser
                    skillTracks={skillTracks}
                    quizzes={quizzes}
                    initialTrackId={syncedClan?.trackId}
                    onSelectQuiz={onSelectQuiz}
                />
            )}
        </main>
    );
};

export default TeacherDashboard;
