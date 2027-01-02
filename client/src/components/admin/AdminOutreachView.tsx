import React, { useState } from 'react';
import { Mail, Send, CheckCircle2, AlertCircle, Users, Compass } from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

interface TrackOption {
    _id: string;
    title: string;
}

interface AdminOutreachViewProps {
    subjects: TrackOption[];
}

const PRESETS = [
    {
        id: 'quiz',
        label: 'Quiz Reminder',
        title: 'New Quiz Waiting For You!',
        message: 'Jump back into your active track and complete your latest quizzes to climb the leaderboard and keep your streak alive.',
        ctaLabel: 'Start Quiz'
    },
    {
        id: 'daily',
        label: 'Daily Challenge',
        title: "Don't Miss Today's Daily Challenge!",
        message: "Today's Daily Challenge is live. Solve it before midnight to protect your streak and earn bonus XP.",
        ctaLabel: 'Play Daily Challenge'
    },
    {
        id: 'tournament',
        label: 'Tournament Alert',
        title: 'Tournament Starting Soon!',
        message: 'A competitive tournament is open for registration. Join now and compete for the top spot on the leaderboard!',
        ctaLabel: 'View Tournaments'
    }
];

export const AdminOutreachView: React.FC<AdminOutreachViewProps> = ({ subjects }) => {
    const [targetType, setTargetType] = useState<'all' | 'track'>('all');
    const [trackId, setTrackId] = useState<string>(subjects[0]?._id || '');
    const [title, setTitle] = useState(PRESETS[0].title);
    const [message, setMessage] = useState(PRESETS[0].message);
    const [ctaLabel, setCtaLabel] = useState(PRESETS[0].ctaLabel);
    const [sending, setSending] = useState(false);
    const [result, setResult] = useState<{ sent: number; failed: number; totalMatched: number } | null>(null);
    const [error, setError] = useState<string | null>(null);

    const applyPreset = (preset: (typeof PRESETS)[number]) => {
        setTitle(preset.title);
        setMessage(preset.message);
        setCtaLabel(preset.ctaLabel);
        setResult(null);
        setError(null);
    };

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim() || !message.trim()) return;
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
                    ctaLabel: ctaLabel.trim() || 'Open Quiz Platform',
                    ctaUrl: '/'
                })
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.message || 'Failed to send reminders');
            }
            setResult({
                sent: data.sent ?? 0,
                failed: data.failed ?? 0,
                totalMatched: data.totalMatched ?? 0
            });
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Failed to send reminders');
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="max-w-3xl space-y-6">
            <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-600/15 text-indigo-500 flex items-center justify-center">
                    <Mail className="w-5 h-5" />
                </div>
                <div>
                    <h2 className="text-xl font-black tracking-tight">Email Reminders &amp; Outreach</h2>
                    <p className="text-xs opacity-70">
                        Send quiz, daily challenge, or tournament email reminders to all players or a specific track.
                    </p>
                </div>
            </div>

            <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                    <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-white/15 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
                    >
                        {p.label}
                    </button>
                ))}
            </div>

            <form onSubmit={handleSend} className="space-y-4 p-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#141210]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                        type="button"
                        onClick={() => setTargetType('all')}
                        className={`flex items-center gap-2 p-3 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                            targetType === 'all'
                                ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                                : 'border-slate-200 dark:border-white/10 opacity-75'
                        }`}
                    >
                        <Users className="w-4 h-4 shrink-0" />
                        <span>All Players</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setTargetType('track')}
                        className={`flex items-center gap-2 p-3 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                            targetType === 'track'
                                ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                                : 'border-slate-200 dark:border-white/10 opacity-75'
                        }`}
                    >
                        <Compass className="w-4 h-4 shrink-0" />
                        <span>Specific Track</span>
                    </button>
                </div>

                {targetType === 'track' && (
                    <div>
                        <label className="block text-xs font-bold mb-1.5">Target Track</label>
                        <select
                            value={trackId}
                            onChange={(e) => setTrackId(e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-transparent text-sm font-medium"
                        >
                            {subjects.map((s) => (
                                <option key={s._id} value={s._id} className="text-black">
                                    {s.title}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <div>
                    <label className="block text-xs font-bold mb-1.5">Email Subject / Title</label>
                    <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-transparent text-sm"
                    />
                </div>

                <div>
                    <label className="block text-xs font-bold mb-1.5">Message</label>
                    <textarea
                        required
                        rows={4}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-transparent text-sm"
                    />
                </div>

                <div>
                    <label className="block text-xs font-bold mb-1.5">Button Label</label>
                    <input
                        type="text"
                        value={ctaLabel}
                        onChange={(e) => setCtaLabel(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-transparent text-sm"
                    />
                </div>

                {error && (
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-bold">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {result && (
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 text-emerald-500 text-xs font-bold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                            Sent {result.sent} reminder email(s) out of {result.totalMatched} matched user(s)
                            {result.failed > 0 ? ` (${result.failed} failed)` : ''}.
                        </span>
                    </div>
                )}

                <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                >
                    <Send className="w-4 h-4" />
                    <span>{sending ? 'Sending...' : 'Send Email Reminder'}</span>
                </button>
            </form>
        </div>
    );
};

export default AdminOutreachView;
