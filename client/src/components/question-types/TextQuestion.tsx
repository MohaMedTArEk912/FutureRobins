import React, { useState, useEffect, useMemo } from 'react';
import { CheckCircle, XCircle, CornerDownLeft, Sparkles, Loader2, Clock } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { evaluateTextAnswer } from '../../lib/stringSimilarity';

export interface QuestionAiEvaluation {
    isCorrect: boolean;
    percentage: number;
    awardedPoints: number;
    feedback: string;
    pendingAdminReview?: boolean;
}

interface TextQuestionProps {
    value?: string;
    correctAnswer?: string | string[] | unknown;
    submitted?: boolean;
    isCorrect?: boolean;
    isReviewingAI?: boolean;
    aiEvaluation?: QuestionAiEvaluation | null;
    onChange: (val: string) => void;
    onSubmit?: () => void;
    readOnly?: boolean;
    placeholder?: string;
    hideSubmitButton?: boolean;
}

export const TextQuestion: React.FC<TextQuestionProps> = ({
    value = '',
    correctAnswer,
    submitted = false,
    isCorrect = false,
    isReviewingAI = false,
    aiEvaluation = null,
    onChange,
    onSubmit,
    readOnly = false,
    placeholder,
    hideSubmitButton = false
}) => {
    const { theme, isBento } = useTheme();
    const { tx } = useLanguage();
    const resolvedPlaceholder = placeholder ?? tx('Type your answer here...', 'اكتب إجابتك هنا...');
    const [localValue, setLocalValue] = useState(value);

    useEffect(() => {
        setLocalValue(value);
    }, [value]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setLocalValue(val);
        onChange(val);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            if (!submitted && !readOnly && !isReviewingAI && onSubmit && localValue.trim()) {
                e.preventDefault();
                e.stopPropagation();
                if (e.nativeEvent && typeof e.nativeEvent.stopImmediatePropagation === 'function') {
                    e.nativeEvent.stopImmediatePropagation();
                }
                onSubmit();
                return;
            }
        }
    };

    const evalResult = useMemo(() => {
        return evaluateTextAnswer(localValue, correctAnswer, 0.70);
    }, [localValue, correctAnswer]);

    const isPendingAdmin = Boolean(submitted && aiEvaluation?.pendingAdminReview);
    const passed = submitted && !isPendingAdmin
        ? (aiEvaluation ? aiEvaluation.isCorrect : (evalResult.isPassed || isCorrect))
        : false;
    const matchPercentage = aiEvaluation && !isPendingAdmin
        ? aiEvaluation.percentage
        : evalResult.percentage;

    return (
        <div className="space-y-4 w-full">
            <div className={`text-xs font-black uppercase tracking-wider flex items-center justify-between flex-wrap gap-2 ${
                theme === 'bento' ? 'text-black dark:text-white' : theme === 'dark' ? 'text-slate-400' : 'text-slate-600'
            }`}>
                <span className="flex items-center gap-1.5">
                    <span>{tx('Written Answer', 'إجابة كتابية')}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md font-black bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-300 dark:border-teal-800">
                        {tx('AI Smart Review', 'مراجعة ذكية بالذكاء الاصطناعي')}
                    </span>
                </span>
            </div>

            <div className="space-y-3">
                <div className="relative">
                    <input
                        type="text"
                        value={localValue}
                        onChange={handleChange}
                        onKeyDown={handleKeyDown}
                        readOnly={readOnly || submitted || isReviewingAI}
                        placeholder={resolvedPlaceholder}
                        autoFocus
                        className={`w-full p-4 sm:p-4.5 rounded-2xl text-base sm:text-lg font-bold transition-all duration-150 outline-none ${
                            theme === 'bento'
                                ? isPendingAdmin
                                    ? 'bg-[#fef9c3] border-[2.5px] border-black text-black shadow-[3px_3px_0px_#000]'
                                    : submitted
                                        ? passed
                                            ? 'bg-[#bef264] border-[2.5px] border-black text-black shadow-[3px_3px_0px_#000]'
                                            : 'bg-[#fecdd3] border-[2.5px] border-black text-black shadow-[3px_3px_0px_#000]'
                                        : 'bg-white dark:bg-[#141210] border-[2.5px] border-black dark:border-white/20 text-black dark:text-white shadow-[4px_4px_0px_#000] focus:shadow-[6px_6px_0px_#000] focus:bg-[#fef9c3] dark:focus:bg-[#1f2937]'
                                : isPendingAdmin
                                    ? 'bg-amber-500/15 border-2 border-amber-500 text-amber-900 dark:text-amber-200'
                                    : submitted
                                        ? passed
                                            ? 'bg-emerald-500/15 border-2 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                                            : 'bg-red-500/15 border-2 border-red-500 text-red-900 dark:text-red-200'
                                        : theme === 'dark'
                                            ? 'bg-[#0e1424] border border-indigo-500/30 text-white shadow-inner focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30 placeholder:text-slate-500'
                                            : 'bg-white border border-slate-300 text-slate-900 shadow-sm focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 placeholder:text-slate-400'
                        } ${submitted || isReviewingAI ? 'cursor-default select-text' : ''} disabled:opacity-95 disabled:cursor-not-allowed`}
                    />
                </div>

                {/* Live AI Review Loading State */}
                {isReviewingAI && (
                    <div className={`p-4 rounded-2xl flex items-center gap-3 animate-in fade-in duration-150 ${
                        isBento
                            ? 'bg-[#fef08a] text-black border-2 border-black shadow-[3px_3px_0px_#000]'
                            : 'bg-indigo-500/15 border border-indigo-500/35 text-indigo-700 dark:text-[#fde047]'
                    }`}>
                        <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                        <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black uppercase tracking-wider">
                                {tx('Reviewing your question now...', 'جاري مراجعة وتصحيح إجابتك الآن...')}
                            </div>
                            <div className="text-[11px] font-semibold opacity-80">
                                {tx('AI is checking your answer and preparing instant feedback.', 'الذكاء الاصطناعي يراجع إجابتك لتجهيز النتيجة فوراً.')}
                            </div>
                        </div>
                    </div>
                )}

                {/* Submit Action Button when not yet submitted */}
                {!submitted && !readOnly && !isReviewingAI && onSubmit && !hideSubmitButton && (
                    <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
                        <span className={`text-[11px] font-bold flex items-center gap-1.5 ${
                            isBento ? 'text-slate-600 dark:text-slate-400' : 'text-gray-400'
                        }`}>
                            <CornerDownLeft className="w-3.5 h-3.5" />
                            Press <kbd className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[10px] font-black">Enter ↵</kbd> or click submit
                        </span>

                        <button
                            type="button"
                            onClick={onSubmit}
                            disabled={!localValue.trim()}
                            className={`px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                isBento
                                    ? 'bg-[#fde047] hover:bg-[#facc15] text-black border-2 border-black shadow-[2.5px_2.5px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 hover:-translate-y-0.5'
                                    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
                            }`}
                        >
                            <span>Submit Answer</span>
                            <CornerDownLeft className="w-3.5 h-3.5" />
                        </button>
                    </div>
                )}

                {/* Submitted Feedback States */}
                {submitted && !isReviewingAI && (
                    isPendingAdmin ? (
                        <div role="status" className={`p-4 sm:p-5 rounded-2xl border transition-all animate-in fade-in duration-200 ${
                            isBento
                                ? 'bg-[#fef9c3] border-2 border-black text-black shadow-[3px_3px_0px_#000]'
                                : 'bg-amber-500/10 border-amber-500/35 text-amber-800 dark:text-amber-200'
                        }`}>
                            <div className="flex items-start gap-3">
                                <Clock className="w-5 h-5 shrink-0 mt-0.5" />
                                <div className="space-y-1 min-w-0 flex-1">
                                    <div className="font-black text-sm sm:text-base">
                                        {tx('Sent to Admin for Review', 'تم إرسال الإجابة للمسؤول للمراجعة')}
                                    </div>
                                    <p className="text-xs font-bold opacity-85 leading-relaxed">
                                        {aiEvaluation?.feedback || tx(
                                            'AI grading was unavailable right now — your response will be reviewed manually by an administrator once you finish the quiz.',
                                            'تعذرت المراجعة التلقائية حالياً — سيتم مراجعة إجابتك يدوياً بواسطة المسؤول فور إنهاء الكويز.'
                                        )}
                                    </p>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className={`p-4 sm:p-5 rounded-2xl border transition-all animate-in fade-in duration-200 ${
                            isBento
                                ? passed
                                    ? 'bg-[#dcfce7] border-2 border-black text-black shadow-[3px_3px_0px_#000]'
                                    : 'bg-[#ffe4e6] border-2 border-black text-black shadow-[3px_3px_0px_#000]'
                                : passed
                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                                    : 'bg-red-500/10 border-red-500/30 text-red-800 dark:text-red-300'
                        }`}>
                            <div className="flex items-start gap-3">
                                {passed ? (
                                    <CheckCircle className={`w-5 h-5 shrink-0 mt-0.5 ${
                                        isBento ? 'text-black' : 'text-emerald-600 dark:text-emerald-400'
                                    }`} />
                                ) : (
                                    <XCircle className={`w-5 h-5 shrink-0 mt-0.5 ${
                                        isBento ? 'text-black' : 'text-red-600 dark:text-red-400'
                                    }`} />
                                )}
                                <div className="space-y-2 min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-black text-sm sm:text-base">
                                            {passed
                                                ? tx('Answer Accepted!', 'إجابة مقبولة!')
                                                : tx('Incorrect Answer', 'إجابة غير صحيحة')}
                                        </span>
                                        <span className={`px-2 py-0.5 rounded-lg text-xs font-black border ${
                                            isBento
                                                ? passed
                                                    ? 'bg-[#bef264] border-black text-black shadow-[1px_1px_0px_#000]'
                                                    : 'bg-[#fecdd3] border-black text-black shadow-[1px_1px_0px_#000]'
                                                : passed
                                                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                                    : 'bg-red-500/20 border-red-500/40 text-red-700 dark:text-red-300'
                                        }`}>
                                            {aiEvaluation ? `AI Score: ${matchPercentage}%` : `${matchPercentage}% Match`}
                                        </span>
                                    </div>

                                    {aiEvaluation?.feedback && (
                                        <p className="text-xs sm:text-sm font-bold leading-relaxed">
                                            {aiEvaluation.feedback}
                                        </p>
                                    )}

                                    {!passed && evalResult.canonicalAnswer && (
                                        <div className="pt-1.5 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                                            <span className="font-extrabold opacity-80 flex items-center gap-1">
                                                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                                                <span>{tx('Reference answer:', 'الإجابة النموذجية:')}</span>
                                            </span>
                                            <span className={`px-2.5 py-1 rounded-xl font-mono text-xs sm:text-sm font-black border inline-block ${
                                                isBento
                                                    ? 'bg-white border-2 border-black text-black shadow-[2px_2px_0px_#000]'
                                                    : 'bg-black/10 dark:bg-white/10 text-gray-900 dark:text-white border border-gray-300 dark:border-white/20'
                                            }`}>
                                                {evalResult.canonicalAnswer}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )
                )}
            </div>
        </div>
    );
};

export default TextQuestion;
