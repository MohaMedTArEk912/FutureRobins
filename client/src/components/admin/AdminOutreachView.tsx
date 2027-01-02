import React, { useMemo, useState } from 'react';
import {
    Mail,
    Send,
    CheckCircle2,
    AlertCircle,
    Users,
    Compass,
    UserCheck,
    Search,
    X,
    Sparkles,
    Trophy,
    Flame,
    Gamepad2,
    BookOpen,
    Eye,
    Check,
    Link as LinkIcon
} from 'lucide-react';
import Avatar from '../Avatar';
import { useTheme } from '../../context/ThemeContext';
import type { UserData } from '../../types';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

interface TrackOption {
    _id: string;
    title: string;
}

interface AdminOutreachViewProps {
    subjects: TrackOption[];
    users: UserData[];
    onNotification?: (type: 'success' | 'error' | 'warning', message: string) => void;
}

interface OutreachPreset {
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    message: string;
    ctaLabel: string;
    ctaUrl: string;
}

const PRESETS: OutreachPreset[] = [
    {
        id: 'quiz',
        label: 'Quiz Reminder',
        icon: BookOpen,
        title: 'New Quiz Waiting in Your Track!',
        message: 'Jump back into your active track and complete your latest quizzes to climb the leaderboard and boost your XP.',
        ctaLabel: 'Start Quiz →',
        ctaUrl: '/'
    },
    {
        id: 'daily',
        label: 'Daily Challenge',
        icon: Flame,
        title: "Don't Miss Today's Daily Challenge!",
        message: "Today's Daily Challenge is live. Solve it before midnight to protect your streak and claim bonus XP.",
        ctaLabel: 'Play Daily Challenge →',
        ctaUrl: '/daily'
    },
    {
        id: 'tournament',
        label: 'Tournament Alert',
        icon: Trophy,
        title: 'Tournament Registration Is Open!',
        message: 'A competitive quiz tournament is live. Lock in your spot and compete for the podium on the global leaderboard!',
        ctaLabel: 'Join Tournament →',
        ctaUrl: '/tournaments'
    },
    {
        id: 'arena',
        label: 'Live Arena',
        icon: Gamepad2,
        title: 'Live Arena Match Starting!',
        message: 'Players are gathering in the Live Arena for real-time head-to-head quiz rounds. Hop in now and test your speed!',
        ctaLabel: 'Enter Live Arena →',
        ctaUrl: '/live-arena'
    },
    {
        id: 'streak',
        label: 'Streak Rescue',
        icon: Sparkles,
        title: 'Keep Your Winning Streak Alive!',
        message: "We noticed you haven't played a quiz recently. Complete a quick round today to keep your momentum and ranking sharp.",
        ctaLabel: 'Resume Now →',
        ctaUrl: '/'
    }
];

const DESTINATION_OPTIONS = [
    { value: '/', label: 'Active Track Dashboard (/)' },
    { value: '/daily', label: 'Daily Challenge (/daily)' },
    { value: '/tournaments', label: 'Tournaments (/tournaments)' },
    { value: '/live-arena', label: 'Live Arena (/live-arena)' },
    { value: '/leaderboard', label: 'Leaderboard (/leaderboard)' },
    { value: '/shop', label: 'Reward Shop (/shop)' }
];

export const AdminOutreachView: React.FC<AdminOutreachViewProps> = ({
    subjects,
    users,
    onNotification
}) => {
    const { isBento } = useTheme();

    const [targetType, setTargetType] = useState<'all' | 'track' | 'selected'>('selected');
    const [trackId, setTrackId] = useState<string>(subjects[0]?._id || '');
    const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
    const [playerSearch, setPlayerSearch] = useState('');
    const [playerTrackFilter, setPlayerTrackFilter] = useState<string>('all');

    const [activePresetId, setActivePresetId] = useState<string>('quiz');
    const [title, setTitle] = useState(PRESETS[0].title);
    const [message, setMessage] = useState(PRESETS[0].message);
    const [ctaLabel, setCtaLabel] = useState(PRESETS[0].ctaLabel);
    const [ctaUrl, setCtaUrl] = useState(PRESETS[0].ctaUrl);

    const [sending, setSending] = useState(false);
    const [result, setResult] = useState<{ sent: number; failed: number; totalMatched: number } | null>(null);
    const [error, setError] = useState<string | null>(null);

    const subjectTitleById = useMemo(() => {
        const map = new Map<string, string>();
        for (const s of subjects) {
            if (s._id) map.set(String(s._id), s.title);
        }
        return map;
    }, [subjects]);

    const players = useMemo(
        () =>
            (Array.isArray(users) ? users : []).filter(
                (u) => u && u.role !== 'admin' && !u.isAdmin && u.userId !== 'demo_student' && u.userId !== 'demo_teacher'
            ),
        [users]
    );

    const trackPlayersCount = useMemo(() => {
        if (!trackId) return 0;
        return players.filter(
            (u) =>
                u.primaryTrackId === trackId ||
                (Array.isArray(u.unlockedTracks) && u.unlockedTracks.includes(trackId))
        ).length;
    }, [players, trackId]);

    const filteredPlayers = useMemo(() => {
        const q = playerSearch.trim().toLowerCase();
        return players.filter((u) => {
            if (playerTrackFilter !== 'all') {
                const inTrack =
                    u.primaryTrackId === playerTrackFilter ||
                    (Array.isArray(u.unlockedTracks) && u.unlockedTracks.includes(playerTrackFilter));
                if (!inTrack) return false;
            }
            if (!q) return true;
            return (
                (u.name || '').toLowerCase().includes(q) ||
                (u.email || '').toLowerCase().includes(q) ||
                (u.userId || '').toLowerCase().includes(q)
            );
        });
    }, [players, playerSearch, playerTrackFilter]);

    const selectedPlayers = useMemo(() => {
        const idSet = new Set(selectedUserIds);
        return players.filter((u) => idSet.has(u.userId));
    }, [players, selectedUserIds]);

    const estimatedRecipientCount =
        targetType === 'all'
            ? players.length
            : targetType === 'track'
                ? trackPlayersCount
                : selectedUserIds.length;

    const previewRecipientName =
        targetType === 'selected' && selectedPlayers.length > 0
            ? selectedPlayers[0].name || 'Player'
            : 'Player';

    const togglePlayer = (userId: string) => {
        setSelectedUserIds((prev) =>
            prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
        );
        setError(null);
        setResult(null);
    };

    const selectAllVisible = () => {
        const visibleIds = filteredPlayers.map((u) => u.userId);
        setSelectedUserIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
        setError(null);
    };

    const clearSelection = () => {
        setSelectedUserIds([]);
        setError(null);
    };

    const applyPreset = (preset: OutreachPreset) => {
        setActivePresetId(preset.id);
        setTitle(preset.title);
        setMessage(preset.message);
        setCtaLabel(preset.ctaLabel);
        setCtaUrl(preset.ctaUrl);
        setResult(null);
        setError(null);
    };

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim() || !message.trim()) {
            setError('Please enter both an email subject and a message.');
            return;
        }
        if (targetType === 'selected' && selectedUserIds.length === 0) {
            setError('Please select at least one player to notify.');
            return;
        }
        if (targetType === 'track' && !trackId) {
            setError('Please select a target track.');
            return;
        }

        setSending(true);
        setResult(null);
        setError(null);

        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_BASE}/users/admin/send-reminder`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {})
                },
                body: JSON.stringify({
                    title: title.trim(),
                    message: message.trim(),
                    targetType,
                    trackId: targetType === 'track' ? trackId : undefined,
                    userIds: targetType === 'selected' ? selectedUserIds : undefined,
                    ctaLabel: ctaLabel.trim() || 'Open Quiz Platform →',
                    ctaUrl: ctaUrl || '/'
                })
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.message || 'Failed to send reminders');
            }
            const nextResult = {
                sent: data.sent ?? 0,
                failed: data.failed ?? 0,
                totalMatched: data.totalMatched ?? 0
            };
            setResult(nextResult);
            onNotification?.(
                nextResult.failed > 0 && nextResult.sent === 0 ? 'warning' : 'success',
                `Sent ${nextResult.sent} reminder email(s) to ${nextResult.totalMatched} matched player(s).`
            );
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Failed to send reminders';
            setError(msg);
            onNotification?.('error', msg);
        } finally {
            setSending(false);
        }
    };

    const cardShell = isBento
        ? 'bg-white text-black border-[2.5px] border-black shadow-[4px_4px_0px_#000] rounded-2xl'
        : 'bg-[#141210] text-[#f5f3ec] border border-[#2b2620] shadow-xl rounded-2xl';

    const inputClass = isBento
        ? 'w-full px-3.5 py-2.5 rounded-xl bg-[#faf8f2] text-black border-2 border-black text-sm font-medium focus:outline-none focus:bg-white focus:shadow-[2px_2px_0px_#000] transition-all'
        : 'w-full px-3.5 py-2.5 rounded-xl bg-[#0e0d0b] text-[#f5f3ec] border border-[#2e2924] text-sm font-medium focus:outline-none focus:border-[#bef264] transition-all';

    const subtlePanel = isBento
        ? 'bg-[#faf8f2] border-2 border-black/20 rounded-xl'
        : 'bg-[#0e0d0b] border border-[#26221d] rounded-xl';

    return (
        <div className="space-y-6 pb-8">
            {/* Header Banner */}
            <div className={`${cardShell} p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                <div className="flex items-center gap-3.5">
                    <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                            isBento
                                ? 'bg-[#bef264] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                : 'bg-[#192211] text-[#bef264] border border-[#bef264]/40'
                        }`}
                    >
                        <Mail className="w-6 h-6" />
                    </div>
                    <div>
                        <h2 className="text-lg sm:text-xl font-black tracking-tight">
                            Instructor Outreach &amp; Email Reminders
                        </h2>
                        <p className={`text-xs font-medium mt-0.5 ${isBento ? 'text-black/70' : 'text-[#a8a29e]'}`}>
                            Target specific players, an entire track, or all players with personalized competitive reminders.
                        </p>
                    </div>
                </div>

                <div
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black shrink-0 self-start sm:self-center ${
                        isBento
                            ? 'bg-[#fde047] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                            : 'bg-[#1c1917] text-[#bef264] border border-[#bef264]/35'
                    }`}
                >
                    <Users className="w-4 h-4" />
                    <span>
                        {estimatedRecipientCount} {estimatedRecipientCount === 1 ? 'Recipient' : 'Recipients'} Selected
                    </span>
                </div>
            </div>

            {/* Quick Templates Strip */}
            <div className="flex flex-wrap items-center gap-2">
                <span className={`text-[10px] font-black uppercase tracking-widest me-1 ${isBento ? 'text-black/65' : 'text-[#a8a29e]'}`}>
                    Quick Templates:
                </span>
                {PRESETS.map((preset) => {
                    const Icon = preset.icon;
                    const active = activePresetId === preset.id;
                    return (
                        <button
                            key={preset.id}
                            type="button"
                            onClick={() => applyPreset(preset)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 ${
                                active
                                    ? isBento
                                        ? 'bg-[#bef264] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                        : 'bg-[#bef264] text-[#0a0908]'
                                    : isBento
                                        ? 'bg-white text-black border-2 border-black/35 hover:border-black'
                                        : 'bg-[#1c1917] text-[#d6d0c7] border border-[#2e2924] hover:border-[#bef264]/50'
                            }`}
                        >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{preset.label}</span>
                        </button>
                    );
                })}
            </div>

            {/* Main 2-Column Studio Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Left Column: Audience + Composer */}
                <form onSubmit={handleSend} className="xl:col-span-7 space-y-5">
                    {/* Step 1: Audience Selector */}
                    <div className={`${cardShell} p-5 space-y-4`}>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black uppercase tracking-widest">
                                1. Choose Audience
                            </span>
                            <span className={`text-[11px] font-bold ${isBento ? 'text-black/60' : 'text-[#a8a29e]'}`}>
                                {players.length} total players available
                            </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {(
                                [
                                    {
                                        id: 'selected',
                                        label: 'Specific Players',
                                        sub: `${selectedUserIds.length} picked`,
                                        icon: UserCheck
                                    },
                                    {
                                        id: 'track',
                                        label: 'Specific Track',
                                        sub: `${trackPlayersCount} in track`,
                                        icon: Compass
                                    },
                                    {
                                        id: 'all',
                                        label: 'All Players',
                                        sub: `${players.length} players`,
                                        icon: Users
                                    }
                                ] as const
                            ).map((opt) => {
                                const Icon = opt.icon;
                                const active = targetType === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                            setTargetType(opt.id);
                                            setError(null);
                                            setResult(null);
                                        }}
                                        className={`p-3 rounded-xl text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                                            active
                                                ? isBento
                                                    ? 'bg-[#bae6fd] text-black border-2 border-black shadow-[3px_3px_0px_#000]'
                                                    : 'bg-[#192211] text-[#bef264] border-2 border-[#bef264]'
                                                : isBento
                                                    ? 'bg-[#faf8f2] text-black/80 border-2 border-black/25 hover:border-black'
                                                    : 'bg-[#0e0d0b] text-[#b5aea4] border border-[#2e2924] hover:border-[#f5f3ec]/30'
                                        }`}
                                    >
                                        <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                                        <div className="min-w-0">
                                            <div className="text-xs font-black leading-tight">{opt.label}</div>
                                            <div className="text-[10px] font-bold opacity-75 mt-0.5">{opt.sub}</div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Track Selector */}
                        {targetType === 'track' && (
                            <div className="pt-1">
                                <label className="block text-[11px] font-black uppercase tracking-wider mb-1.5 opacity-80">
                                    Target Track
                                </label>
                                <select
                                    value={trackId}
                                    onChange={(e) => setTrackId(e.target.value)}
                                    className={inputClass}
                                >
                                    {subjects.length === 0 ? (
                                        <option value="">No tracks available</option>
                                    ) : (
                                        subjects.map((s) => (
                                            <option key={s._id} value={s._id} className="text-black bg-white">
                                                {s.title}
                                            </option>
                                        ))
                                    )}
                                </select>
                            </div>
                        )}

                        {/* Specific Player Picker */}
                        {targetType === 'selected' && (
                            <div className="space-y-3 pt-1">
                                {/* Selected Chips */}
                                {selectedPlayers.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                        {selectedPlayers.map((u) => (
                                            <span
                                                key={u.userId}
                                                className={`inline-flex items-center gap-1.5 ps-2.5 pe-1.5 py-1 rounded-full text-[11px] font-black ${
                                                    isBento
                                                        ? 'bg-[#fde047] text-black border border-black'
                                                        : 'bg-[#bef264]/15 text-[#bef264] border border-[#bef264]/40'
                                                }`}
                                            >
                                                <span className="max-w-[140px] truncate">{u.name || u.userId}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => togglePlayer(u.userId)}
                                                    aria-label={`Remove ${u.name || u.userId}`}
                                                    className="p-0.5 rounded-full hover:bg-black/15 cursor-pointer"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {/* Search & Filter Bar */}
                                <div className="flex flex-col sm:flex-row gap-2">
                                    <div className="relative flex-1">
                                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={playerSearch}
                                            onChange={(e) => setPlayerSearch(e.target.value)}
                                            placeholder="Search players by name, email, or username..."
                                            className={`${inputClass} pl-9`}
                                        />
                                    </div>
                                    <select
                                        value={playerTrackFilter}
                                        onChange={(e) => setPlayerTrackFilter(e.target.value)}
                                        className={`${inputClass} sm:w-44`}
                                    >
                                        <option value="all" className="text-black bg-white">
                                            All Tracks
                                        </option>
                                        {subjects.map((s) => (
                                            <option key={s._id} value={s._id} className="text-black bg-white">
                                                {s.title}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* Bulk Selection Controls */}
                                <div className="flex items-center justify-between text-[11px] font-bold">
                                    <span className="opacity-70">
                                        Showing {filteredPlayers.length} player{filteredPlayers.length === 1 ? '' : 's'}
                                    </span>
                                    <div className="flex items-center gap-3">
                                        <button
                                            type="button"
                                            onClick={selectAllVisible}
                                            disabled={filteredPlayers.length === 0}
                                            className={`underline cursor-pointer disabled:opacity-40 ${
                                                isBento ? 'text-black font-black' : 'text-[#bef264]'
                                            }`}
                                        >
                                            Select visible ({filteredPlayers.length})
                                        </button>
                                        {selectedUserIds.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={clearSelection}
                                                className="underline text-rose-500 cursor-pointer"
                                            >
                                                Clear ({selectedUserIds.length})
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Scrollable Player List */}
                                <div className={`${subtlePanel} max-h-64 overflow-y-auto divide-y ${isBento ? 'divide-black/10' : 'divide-white/5'}`}>
                                    {filteredPlayers.length === 0 ? (
                                        <div className="p-6 text-center text-xs font-bold opacity-60">
                                            No players match your search.
                                        </div>
                                    ) : (
                                        filteredPlayers.map((u) => {
                                            const isSelected = selectedUserIds.includes(u.userId);
                                            const trackName = u.primaryTrackId
                                                ? subjectTitleById.get(String(u.primaryTrackId))
                                                : undefined;

                                            return (
                                                <button
                                                    key={u.userId}
                                                    type="button"
                                                    onClick={() => togglePlayer(u.userId)}
                                                    className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                                                        isSelected
                                                            ? isBento
                                                                ? 'bg-[#bef264]/40'
                                                                : 'bg-[#bef264]/12'
                                                            : isBento
                                                                ? 'hover:bg-black/5'
                                                                : 'hover:bg-white/5'
                                                    }`}
                                                >
                                                    <div
                                                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-all ${
                                                            isSelected
                                                                ? isBento
                                                                    ? 'bg-black text-[#bef264] border-2 border-black'
                                                                    : 'bg-[#bef264] text-[#0a0908]'
                                                                : isBento
                                                                    ? 'bg-white border-2 border-black/40'
                                                                    : 'border border-[#3f3a34]'
                                                        }`}
                                                    >
                                                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                                    </div>

                                                    <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0 flex items-center justify-center bg-black/10">
                                                        {u.avatar ? (
                                                            <Avatar config={u.avatar} size="sm" className="w-full h-full" />
                                                        ) : (
                                                            <span className="text-xs font-black">
                                                                {(u.name || u.userId || 'P').charAt(0).toUpperCase()}
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-xs font-black truncate">
                                                                {u.name || u.userId}
                                                            </span>
                                                            {trackName && (
                                                                <span
                                                                    className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md shrink-0 ${
                                                                        isBento
                                                                            ? 'bg-[#bae6fd] text-black border border-black/50'
                                                                            : 'bg-white/10 text-[#d6d0c7]'
                                                                    }`}
                                                                >
                                                                    {trackName}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] opacity-65 truncate">
                                                            {u.email || `@${u.userId}`}
                                                        </div>
                                                    </div>

                                                    <div className="hidden sm:flex items-center gap-2 text-[10px] font-black opacity-75 shrink-0">
                                                        <span>🔥 {u.streak || 0}</span>
                                                        <span>⚡ {u.xp || 0} XP</span>
                                                    </div>
                                                </button>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Step 2: Message Composer */}
                    <div className={`${cardShell} p-5 space-y-4`}>
                        <div className="text-xs font-black uppercase tracking-widest">
                            2. Compose Reminder Email
                        </div>

                        <div>
                            <label className="block text-[11px] font-black uppercase tracking-wider mb-1.5 opacity-80">
                                Subject / Heading
                            </label>
                            <input
                                type="text"
                                required
                                value={title}
                                onChange={(e) => {
                                    setTitle(e.target.value);
                                    setActivePresetId('custom');
                                }}
                                placeholder="e.g. New Python Quiz Is Live!"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className="block text-[11px] font-black uppercase tracking-wider mb-1.5 opacity-80">
                                Message Body
                            </label>
                            <textarea
                                required
                                rows={4}
                                value={message}
                                onChange={(e) => {
                                    setMessage(e.target.value);
                                    setActivePresetId('custom');
                                }}
                                placeholder="Write a clear, motivating reminder..."
                                className={`${inputClass} resize-y`}
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-[11px] font-black uppercase tracking-wider mb-1.5 opacity-80">
                                    Button Text
                                </label>
                                <input
                                    type="text"
                                    value={ctaLabel}
                                    onChange={(e) => setCtaLabel(e.target.value)}
                                    placeholder="Open Quiz Platform →"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-black uppercase tracking-wider mb-1.5 opacity-80">
                                    Destination Link
                                </label>
                                <div className="relative">
                                    <LinkIcon className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                                    <select
                                        value={ctaUrl}
                                        onChange={(e) => setCtaUrl(e.target.value)}
                                        className={`${inputClass} pl-8`}
                                    >
                                        {DESTINATION_OPTIONS.map((d) => (
                                            <option key={d.value} value={d.value} className="text-black bg-white">
                                                {d.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>

                        {error && (
                            <div
                                className={`flex items-center gap-2.5 p-3.5 rounded-xl text-xs font-bold ${
                                    isBento
                                        ? 'bg-[#fecdd3] text-black border-2 border-black'
                                        : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                }`}
                            >
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}

                        {result && (
                            <div
                                className={`flex items-center gap-2.5 p-3.5 rounded-xl text-xs font-bold ${
                                    isBento
                                        ? 'bg-[#bef264] text-black border-2 border-black'
                                        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                }`}
                            >
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>
                                    Delivered {result.sent} reminder email{result.sent === 1 ? '' : 's'} out of{' '}
                                    {result.totalMatched} matched player{result.totalMatched === 1 ? '' : 's'}
                                    {result.failed > 0 ? ` (${result.failed} skipped/failed)` : ''}.
                                </span>
                            </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <span className="text-[11px] font-bold opacity-70">
                                {estimatedRecipientCount === 0
                                    ? 'Select at least 1 recipient to send'
                                    : `Ready to email ${estimatedRecipientCount} player${estimatedRecipientCount === 1 ? '' : 's'}`}
                            </span>

                            <button
                                type="submit"
                                disabled={sending || estimatedRecipientCount === 0}
                                className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed ${
                                    isBento
                                        ? 'bg-[#bef264] hover:bg-[#a3e635] text-black border-2 border-black shadow-[3px_3px_0px_#000]'
                                        : 'bg-[#bef264] hover:bg-[#d2fa8a] text-[#0a0908] shadow-[0_4px_0_#050504]'
                                }`}
                            >
                                <Send className="w-4 h-4" />
                                <span>
                                    {sending
                                        ? 'Sending Emails...'
                                        : `Send to ${estimatedRecipientCount} Player${estimatedRecipientCount === 1 ? '' : 's'}`}
                                </span>
                            </button>
                        </div>
                    </div>
                </form>

                {/* Right Column: Live Email Preview */}
                <div className="xl:col-span-5 xl:sticky xl:top-6 space-y-4">
                    <div className={`${cardShell} overflow-hidden`}>
                        <div
                            className={`px-4 py-3 flex items-center justify-between border-b ${
                                isBento ? 'bg-[#faf8f2] border-black/20' : 'bg-[#1a1714] border-[#2b2620]'
                            }`}
                        >
                            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
                                <Eye className="w-4 h-4" />
                                <span>Live Email Preview</span>
                            </div>
                            <span
                                className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                    isBento ? 'bg-[#fde047] text-black border border-black' : 'bg-white/10 text-[#d6d0c7]'
                                }`}
                            >
                                {ctaUrl}
                            </span>
                        </div>

                        {/* Simulated Email Metadata */}
                        <div className={`px-4 py-3 text-[11px] space-y-1 border-b ${isBento ? 'border-black/10' : 'border-white/5'}`}>
                            <div className="flex gap-2">
                                <span className="font-black opacity-55 w-14 shrink-0">To:</span>
                                <span className="font-bold truncate">
                                    {targetType === 'all'
                                        ? `All Players (${players.length})`
                                        : targetType === 'track'
                                            ? `${subjectTitleById.get(trackId) || 'Selected Track'} (${trackPlayersCount})`
                                            : selectedPlayers.length === 0
                                                ? 'No players selected yet'
                                                : selectedPlayers.length === 1
                                                    ? `${selectedPlayers[0].name} <${selectedPlayers[0].email || selectedPlayers[0].userId}>`
                                                    : `${selectedPlayers[0].name} + ${selectedPlayers.length - 1} more`}
                                </span>
                            </div>
                            <div className="flex gap-2">
                                <span className="font-black opacity-55 w-14 shrink-0">Subject:</span>
                                <span className="font-black truncate">
                                    {title.trim() || 'Reminder'} — Quiz Platform
                                </span>
                            </div>
                        </div>

                        {/* Simulated Branded Email Card */}
                        <div className="p-4 sm:p-5 bg-slate-100 dark:bg-[#0b0a09]">
                            <div className="rounded-2xl overflow-hidden bg-white text-slate-900 shadow-lg border border-slate-200">
                                <div className="bg-violet-600 text-white px-5 py-4">
                                    <span className="inline-block text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-white/20 mb-2">
                                        PLATFORM ALERT
                                    </span>
                                    <h3 className="text-base font-black leading-snug">
                                        {title.trim() || 'Your Reminder Heading'}
                                    </h3>
                                </div>
                                <div className="p-5 space-y-4 text-xs leading-relaxed text-slate-700">
                                    <p className="font-semibold text-slate-900">
                                        Hi {previewRecipientName},
                                    </p>
                                    <div className="p-3.5 rounded-xl bg-slate-50 border-l-4 border-violet-600 whitespace-pre-line font-medium text-slate-800">
                                        {message.trim() || 'Your reminder message will appear here...'}
                                    </div>
                                    <div className="pt-1">
                                        <span className="inline-block px-4 py-2.5 rounded-xl bg-violet-600 text-white font-black text-xs shadow-sm">
                                            {ctaLabel.trim() || 'Open Quiz Platform →'}
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 pt-2 border-t border-slate-100">
                                        Quiz Platform Notifications • Sent via Admin Outreach
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminOutreachView;
