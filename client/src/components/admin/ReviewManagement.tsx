import React, { useState } from 'react';
import { Check, BookOpen, Clock, AlertTriangle, RefreshCw } from 'lucide-react';
import Avatar from '../Avatar.tsx';
import type { AttemptData, Quiz, UserData, DetailedAnswer } from '../../types/index.ts';
import { api } from '../../lib/api.ts';
import { useTheme } from '../../context/ThemeContext.tsx';
import { useLanguage } from '../../context/LanguageContext.tsx';

interface ReviewManagementProps {
    currentUser: UserData;
    users: UserData[];
    quizzes: Quiz[];
    pendingReviews: AttemptData[];
    isLoading?: boolean;
    loadError?: string | null;
    onRetry?: () => void | Promise<void>;
    onRefresh: () => void | Promise<void>;
    onNotification: (type: 'success' | 'error', message: string) => void;
}

const ReviewManagement: React.FC<ReviewManagementProps> = ({
    currentUser,
    users,
    quizzes,
    pendingReviews,
    isLoading = false,
    loadError = null,
    onRetry,
    onRefresh,
    onNotification
}) => {
    const { isBento } = useTheme();
    const { tx } = useLanguage();
    const [reviewingAttempt, setReviewingAttempt] = useState<AttemptData | null>(null);
    const [reviewFeedback, setReviewFeedback] = useState<Record<number, string>>({});
    const [questionScores, setQuestionScores] = useState<Record<number, number>>({});
    const [isSubmittingReview, setIsSubmittingReview] = useState(false);

    const getQuizForAttempt = (attempt: AttemptData) => {
        return quizzes.find((q) => q.id === attempt.quizId || q._id === attempt.quizId);
    };

    const reviewQuestions = reviewingAttempt
        ? (Array.isArray(reviewingAttempt.attemptQuestions) && reviewingAttempt.attemptQuestions.length > 0
            ? reviewingAttempt.attemptQuestions
            : Array.isArray(getQuizForAttempt(reviewingAttempt)?.questions)
                ? getQuizForAttempt(reviewingAttempt)!.questions
                : [])
        : [];

    const openAttemptForReview = (attempt: AttemptData) => {
        const qs = Array.isArray(attempt.attemptQuestions) && attempt.attemptQuestions.length > 0
            ? attempt.attemptQuestions
            : (getQuizForAttempt(attempt)?.questions || []);

        const initialScores: Record<number, number> = {};
        const initialFb: Record<number, string> = {};
        qs.forEach((q, idx) => {
            const ans = attempt.answers?.[idx] ?? attempt.answers?.[q.id];
            const isObj = typeof ans === 'object' && ans !== null;
            const detailed = isObj ? (ans as DetailedAnswer) : null;
            if (q.type === 'text' || q.isCompiler || q.type === 'compiler' || detailed?.pendingAdminReview) {
                initialScores[idx] = typeof detailed?.awardedPoints === 'number'
                    ? detailed.awardedPoints
                    : (detailed?.isCorrect ? (q.points || 1) : 0);
                const existingFb = attempt.feedback && typeof attempt.feedback === 'object'
                    ? String((attempt.feedback as Record<string | number, unknown>)[idx] ?? '')
                    : '';
                if (existingFb) initialFb[idx] = existingFb;
            }
        });
        setQuestionScores(initialScores);
        setReviewFeedback(initialFb);
        setReviewingAttempt(attempt);
    };

    const handleReviewSubmit = async () => {
        if (!reviewingAttempt || isSubmittingReview) return;
        setIsSubmittingReview(true);

        try {
            await api.submitReview(
                reviewingAttempt.attemptId,
                {
                    feedback: reviewFeedback,
                    questionScores
                },
                currentUser.userId
            );

            setReviewingAttempt(null);
            setReviewFeedback({});
            setQuestionScores({});
            onNotification('success', 'Review submitted and student score updated!');
            await Promise.resolve(onRefresh());
        } catch (error) {
            console.error('Submit review error:', error);
            onNotification('error', 'Failed to submit review');
        } finally {
            setIsSubmittingReview(false);
        }
    };

    const totalAwardedOpenPoints = Object.values(questionScores).reduce((a, b) => a + b, 0);
    const showErrorState = Boolean(loadError) && !reviewingAttempt;
    const showLoadingState = isLoading && pendingReviews.length === 0 && !reviewingAttempt && !showErrorState;
    const showEmptyState = !showErrorState && !showLoadingState && pendingReviews.length === 0 && !reviewingAttempt;

    return (
        <div className={`animate-in fade-in duration-300 ${showEmptyState || showErrorState || showLoadingState ? 'flex grow flex-col' : 'space-y-4'}`}>
            {showErrorState ? (
                <div
                    className={`flex grow flex-col items-center justify-center p-6 text-center space-y-4 ${
                        isBento
                            ? 'bg-white rounded-2xl border-[2.5px] border-black shadow-[5px_5px_0px_#000]'
                            : 'bg-white/60 dark:bg-[#1c1917]/60 backdrop-blur-xl rounded-[2.5rem] border border-rose-500/35 shadow-sm'
                    }`}
                >
                    <div
                        className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto ${
                            isBento
                                ? 'bg-[#fecdd3] border-2 border-black text-black shadow-[3px_3px_0px_#000]'
                                : 'bg-rose-500/15 text-rose-400 border border-rose-500/35'
                        }`}
                    >
                        <AlertTriangle className="w-8 h-8" aria-hidden="true" />
                    </div>
                    <div className="space-y-1 max-w-md">
                        <p className={`font-black uppercase tracking-wider text-sm ${isBento ? 'text-black' : 'text-[#f5f3ec]'}`}>
                            {tx('Could not load pending reviews', 'تعذر تحميل المراجعات المعلقة')}
                        </p>
                        <p className={`text-xs font-medium ${isBento ? 'text-slate-700' : 'text-[#a8a29e]'}`}>
                            {loadError}
                        </p>
                    </div>
                    {onRetry && (
                        <button
                            type="button"
                            onClick={() => void onRetry()}
                            className={`min-h-11 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer ${
                                isBento
                                    ? 'bg-[#bef264] hover:bg-[#a3e635] text-black border-2 border-black shadow-[3px_3px_0px_#000]'
                                    : 'bg-[#bef264] hover:bg-[#d2fa8a] text-[#0a0908]'
                            }`}
                        >
                            <RefreshCw className="w-4 h-4" aria-hidden="true" />
                            <span>{tx('Retry Reviews', 'إعادة المحاولة')}</span>
                        </button>
                    )}
                </div>
            ) : showLoadingState ? (
                <div
                    className={`flex grow flex-col items-center justify-center p-6 text-center space-y-3 ${
                        isBento
                            ? 'bg-white rounded-2xl border-[2.5px] border-black shadow-[5px_5px_0px_#000]'
                            : 'bg-white/60 dark:bg-[#1c1917]/60 backdrop-blur-xl rounded-[2.5rem] border border-white/20 dark:border-white/5 shadow-sm'
                    }`}
                >
                    <RefreshCw className="w-8 h-8 animate-spin text-teal-500 mx-auto" aria-hidden="true" />
                    <p className={`font-black uppercase tracking-wider text-xs ${isBento ? 'text-black' : 'text-[#a8a29e]'}`}>
                        {tx('Loading pending reviews…', 'جاري تحميل المراجعات المعلقة…')}
                    </p>
                </div>
            ) : showEmptyState ? (
                <div
                    className={`flex grow flex-col items-center justify-center p-6 text-center ${
                        isBento
                            ? 'bg-white rounded-2xl border-[2.5px] border-black shadow-[5px_5px_0px_#000]'
                            : 'bg-white/60 dark:bg-[#1c1917]/60 backdrop-blur-xl rounded-[2.5rem] border border-white/20 dark:border-white/5 shadow-sm'
                    }`}
                >
                    <div
                        className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 ${
                            isBento
                                ? 'bg-[#bef264] border-2 border-black text-black shadow-[3px_3px_0px_#000]'
                                : 'bg-emerald-500/10 text-emerald-500'
                        }`}
                    >
                        <Check className="w-10 h-10" />
                    </div>
                    <p
                        className={`font-black uppercase tracking-widest text-sm ${
                            isBento ? 'text-black' : 'text-gray-500 dark:text-gray-400'
                        }`}
                    >
                        {tx('All caught up! AI graded all submissions.', 'كل المراجعات مكتملة! لا توجد إجابات معلقة.')}
                    </p>
                </div>
            ) : reviewingAttempt ? (
                <div className="space-y-6">
                    <div
                        className={`flex flex-col sm:flex-row justify-between items-center p-3.5 sm:p-6 sticky top-0 sm:top-2 z-20 ${
                            isBento
                                ? 'bg-white rounded-2xl border-[3px] border-black shadow-[6px_6px_0px_#000]'
                                : 'bg-white/90 dark:bg-[#1c1917]/95 backdrop-blur-3xl rounded-3xl border border-white/20 dark:border-white/10 shadow-2xl'
                        }`}
                    >
                        <div className="flex items-center gap-4 mb-4 sm:mb-0">
                            <div
                                className={`w-14 h-14 rounded-2xl flex items-center justify-center overflow-hidden ${
                                    isBento
                                        ? 'bg-[#fed7aa] border-2 border-black shadow-[2px_2px_0px_#000]'
                                        : 'bg-teal-600 p-0.5 shadow-xl'
                                }`}
                            >
                                <div className={`w-full h-full flex items-center justify-center overflow-hidden ${isBento ? '' : 'bg-white dark:bg-[#1c1917] rounded-[14px]'}`}>
                                    {(() => {
                                        const student = users?.find((u) => u.userId === reviewingAttempt.userId);
                                        return student?.avatar ? (
                                            <Avatar config={student.avatar} size="md" className="w-full h-full" />
                                        ) : (
                                            <span className={`font-black text-lg ${isBento ? 'text-black' : 'text-teal-600'}`}>
                                                {(reviewingAttempt.userName || 'S').charAt(0)}
                                            </span>
                                        );
                                    })()}
                                </div>
                            </div>
                            <div>
                                <h3 className={`text-xl font-black uppercase tracking-tight ${isBento ? 'text-black' : 'text-gray-900 dark:text-white'}`}>
                                    {tx('Grading', 'تصحيح')}{' '}
                                    <span className={isBento ? 'underline decoration-2' : 'text-indigo-600 dark:text-[#bef264]'}>
                                        {reviewingAttempt.userName || 'Student'}
                                    </span>
                                </h3>
                                <p className={`text-xs font-bold uppercase tracking-widest ${isBento ? 'text-slate-700' : 'text-gray-400'}`}>
                                    {reviewingAttempt.quizTitle || getQuizForAttempt(reviewingAttempt)?.title || 'Quiz'}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-3 w-full sm:w-auto">
                            <div
                                className={`px-4 py-2 rounded-2xl text-center flex-1 sm:flex-none ${
                                    isBento
                                        ? 'bg-[#fef9c3] border-2 border-black shadow-[2px_2px_0px_#000]'
                                        : 'bg-gray-50 dark:bg-black/30 border border-white/10'
                                }`}
                            >
                                <div className={`text-[10px] font-black uppercase tracking-wider ${isBento ? 'text-black' : 'text-gray-400'}`}>
                                    Awarded
                                </div>
                                <div className={`text-base font-black ${isBento ? 'text-black' : 'text-emerald-400'}`}>
                                    {totalAwardedOpenPoints} pts
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setReviewingAttempt(null)}
                                className={`btn-unstyled px-4 py-3 font-black text-xs uppercase tracking-widest transition-all cursor-pointer ${
                                    isBento
                                        ? 'bg-white hover:bg-[#fecdd3] text-black rounded-xl border-2 border-black shadow-[2px_2px_0px_#000]'
                                        : 'bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 rounded-2xl text-gray-600 dark:text-gray-400'
                                }`}
                            >
                                {tx('Cancel', 'إلغاء')}
                            </button>
                            <button
                                type="button"
                                disabled={isSubmittingReview}
                                onClick={() => void handleReviewSubmit()}
                                className={`btn-unstyled flex-1 sm:flex-none px-6 py-3 font-black text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 ${
                                    isBento
                                        ? 'bg-[#bef264] hover:bg-[#a3e635] text-black rounded-xl border-2 border-black shadow-[3px_3px_0px_#000]'
                                        : 'bg-teal-600 text-white rounded-2xl shadow-lg shadow-teal-500/30 hover:-translate-y-0.5'
                                }`}
                            >
                                {isSubmittingReview ? tx('Saving...', 'جاري الحفظ...') : tx('Submit Review', 'اعتماد المراجعة')}
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                        {reviewQuestions.map((q, idx) => {
                            const ans = reviewingAttempt.answers?.[idx] ?? reviewingAttempt.answers?.[q.id];
                            const detailed = (typeof ans === 'object' && ans !== null) ? (ans as DetailedAnswer) : null;
                            const isOpenQuestion = q.type === 'text' || q.isCompiler || q.type === 'compiler' || Boolean(detailed?.pendingAdminReview);
                            if (!isOpenQuestion) return null;

                            const maxPts = q.points || 1;
                            const studentText = detailed && 'selected' in detailed
                                ? (detailed.selected !== undefined && detailed.selected !== null ? String(detailed.selected) : '')
                                : (ans !== undefined && ans !== null ? String(ans) : '');
                            const expectedText = q.compilerConfig?.referenceCode
                                || (Array.isArray(q.correctAnswer) ? q.correctAnswer.join(' / ') : (q.correctAnswer !== undefined && q.correctAnswer !== null ? String(q.correctAnswer) : ''));

                            return (
                                <div
                                    key={q.id ?? idx}
                                    className={`p-6 space-y-5 transition-all ${
                                        isBento
                                            ? 'bg-white rounded-2xl border-[2.5px] border-black shadow-[5px_5px_0px_#000]'
                                            : 'bg-white/60 dark:bg-[#1c1917]/60 backdrop-blur-xl rounded-[2rem] border border-white/20 dark:border-white/10 shadow-sm'
                                    }`}
                                >
                                    <div className="flex justify-between items-start gap-3">
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2 mb-2 flex-wrap">
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${
                                                    isBento
                                                        ? 'bg-[#fed7aa] text-black border border-black'
                                                        : 'bg-teal-500/10 text-teal-400 border border-teal-500/20'
                                                }`}>
                                                    Q{idx + 1}
                                                </span>
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${
                                                    isBento
                                                        ? 'bg-[#bae6fd] text-black border border-black'
                                                        : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                                                }`}>
                                                    {q.isCompiler || q.type === 'compiler' ? 'Code Solution' : 'Written Answer'}
                                                </span>
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1 ${
                                                    isBento
                                                        ? 'bg-[#fef08a] text-black border border-black'
                                                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                                }`}>
                                                    <Clock className="w-3 h-3" />
                                                    <span>AI Fallback</span>
                                                </span>
                                            </div>
                                            <p className={`text-base sm:text-lg font-black leading-snug ${isBento ? 'text-black' : 'text-gray-900 dark:text-white'}`}>
                                                {q.question}
                                            </p>
                                        </div>
                                        <div className={`flex flex-col items-center p-2.5 rounded-2xl min-w-[72px] ${
                                            isBento
                                                ? 'bg-[#fef08a] border-2 border-black shadow-[2px_2px_0px_#000]'
                                                : 'bg-gray-50 dark:bg-black/30 border border-white/10'
                                        }`}>
                                            <span className={`text-[10px] font-black uppercase ${isBento ? 'text-black' : 'text-gray-400'}`}>Max</span>
                                            <span className={`text-lg font-black ${isBento ? 'text-black' : 'text-indigo-400'}`}>{maxPts}</span>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label className={`text-[10px] font-black uppercase tracking-widest block ${isBento ? 'text-black' : 'text-gray-400'}`}>
                                            Student Response
                                        </label>
                                        <pre className={`p-4 rounded-2xl font-mono text-xs sm:text-sm whitespace-pre-wrap break-words ${
                                            isBento
                                                ? 'bg-[#f5f3ec] border-2 border-black text-black'
                                                : 'bg-[#0a0908]/70 text-gray-100 border border-white/10'
                                        }`}>
                                            {studentText || 'No answer provided.'}
                                        </pre>
                                    </div>

                                    {(expectedText || q.explanation) && (
                                        <div className={`p-4 rounded-2xl flex gap-3 items-start ${
                                            isBento
                                                ? 'bg-[#d9f99d] border-2 border-black text-black'
                                                : 'bg-emerald-500/10 border border-emerald-500/20'
                                        }`}>
                                            <BookOpen className="w-4 h-4 shrink-0 mt-1" />
                                            <div className="space-y-1 min-w-0">
                                                <div className="text-[10px] font-black uppercase tracking-widest">Reference Answer &amp; Guide</div>
                                                {expectedText && (
                                                    <div className="text-xs font-mono font-black break-words">{expectedText}</div>
                                                )}
                                                {q.explanation && (
                                                    <p className="text-xs font-semibold opacity-85">{q.explanation}</p>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    <div className={`grid grid-cols-1 sm:grid-cols-4 gap-4 pt-4 ${isBento ? 'border-t-2 border-black/15' : 'border-t border-white/10'}`}>
                                        <div className="sm:col-span-1">
                                            <label className={`text-[10px] font-black uppercase tracking-widest mb-1.5 block ${isBento ? 'text-black' : 'text-gray-400'}`}>
                                                Points (0 – {maxPts})
                                            </label>
                                            <div className="flex items-center gap-1.5">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={maxPts}
                                                    value={questionScores[idx] ?? 0}
                                                    onChange={(e) => {
                                                        const v = Math.max(0, Math.min(maxPts, parseInt(e.target.value, 10) || 0));
                                                        setQuestionScores(prev => ({ ...prev, [idx]: v }));
                                                    }}
                                                    className={`w-full rounded-xl px-3 py-2.5 font-black text-sm outline-none ${
                                                        isBento
                                                            ? 'bg-white border-2 border-black text-black'
                                                            : 'bg-black/40 border border-white/15 text-white focus:border-[#bef264]'
                                                    }`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setQuestionScores(prev => ({ ...prev, [idx]: maxPts }))}
                                                    className={`px-2.5 py-2.5 rounded-xl text-[10px] font-black uppercase shrink-0 cursor-pointer ${
                                                        isBento
                                                            ? 'bg-[#bef264] text-black border-2 border-black'
                                                            : 'bg-[#bef264] text-[#0a0908]'
                                                    }`}
                                                >
                                                    Full
                                                </button>
                                            </div>
                                        </div>
                                        <div className="sm:col-span-3">
                                            <label className={`text-[10px] font-black uppercase tracking-widest mb-1.5 block ${isBento ? 'text-black' : 'text-gray-400'}`}>
                                                Feedback for Student
                                            </label>
                                            <input
                                                type="text"
                                                value={reviewFeedback[idx] || ''}
                                                placeholder="Optional note explaining awarded points..."
                                                onChange={(e) => setReviewFeedback(prev => ({ ...prev, [idx]: e.target.value }))}
                                                className={`w-full rounded-xl px-4 py-2.5 font-bold text-sm outline-none ${
                                                    isBento
                                                        ? 'bg-white border-2 border-black text-black'
                                                        : 'bg-black/40 border border-white/15 text-white focus:border-[#bef264]'
                                                }`}
                                            />
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {pendingReviews.map((attempt) => (
                        <div
                            key={attempt.attemptId}
                            className={`p-5 transition-all group flex items-center justify-between gap-3 ${
                                isBento
                                    ? 'bg-white rounded-2xl border-[2.5px] border-black shadow-[5px_5px_0px_#000] hover:-translate-y-0.5'
                                    : 'bg-white/60 dark:bg-[#1c1917]/60 backdrop-blur-xl rounded-3xl border border-white/20 dark:border-white/5 hover:border-indigo-500/30 shadow-sm'
                            }`}
                        >
                            <div className="flex items-center gap-4 min-w-0">
                                <div
                                    className={`w-12 h-12 rounded-2xl flex items-center justify-center overflow-hidden font-black shrink-0 ${
                                        isBento
                                            ? 'bg-[#fed7aa] border-2 border-black text-black shadow-[2px_2px_0px_#000]'
                                            : 'bg-indigo-500 p-0.5 shadow-lg text-indigo-600'
                                    }`}
                                >
                                    <div className={`w-full h-full flex items-center justify-center overflow-hidden ${isBento ? '' : 'bg-white dark:bg-[#1c1917] rounded-[14px]'}`}>
                                        {(() => {
                                            const student = users?.find((u) => u.userId === attempt.userId);
                                            return student?.avatar ? (
                                                <Avatar config={student.avatar} size="sm" className="w-full h-full" />
                                            ) : (
                                                (attempt.userName || 'S').charAt(0)
                                            );
                                        })()}
                                    </div>
                                </div>
                                <div className="min-w-0">
                                    <h4 className={`font-black uppercase tracking-tight truncate ${isBento ? 'text-black' : 'text-gray-900 dark:text-white'}`}>
                                        {attempt.userName || 'Student'}
                                    </h4>
                                    <div className={`text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 mt-0.5 ${isBento ? 'text-slate-600' : 'text-gray-400'}`}>
                                        <span className="truncate">{attempt.quizTitle || 'Quiz'}</span>
                                        <span className="w-1 h-1 rounded-full bg-gray-400 shrink-0" />
                                        <span className="shrink-0">{attempt.completedAt ? new Date(attempt.completedAt).toLocaleDateString() : 'Recent'}</span>
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => openAttemptForReview(attempt)}
                                className={`btn-unstyled px-5 py-2.5 font-black text-xs uppercase tracking-widest transition-all cursor-pointer shrink-0 ${
                                    isBento
                                        ? 'bg-[#bef264] hover:bg-[#a3e635] text-black rounded-xl border-2 border-black shadow-[3px_3px_0px_#000]'
                                        : 'bg-indigo-500/15 text-indigo-400 rounded-2xl hover:bg-indigo-600 hover:text-white'
                                }`}
                            >
                                {tx('Review', 'مراجعة')}
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default ReviewManagement;
