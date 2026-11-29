import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowDown, Check, X } from 'lucide-react';
import { MathRenderer } from '../common/MathRenderer';
import { useTheme } from '../../context/ThemeContext';
import { shuffleOrderingItems } from '../../utils/shuffle';

interface OrderingQuestionProps {
    items: string[];
    correctOrder?: string[];
    submitted?: boolean;
    onChange: (orderedItems: string[]) => void;
    readOnly?: boolean;
}

export const OrderingQuestion: React.FC<OrderingQuestionProps> = ({
    items: initialItems = [],
    correctOrder,
    submitted = false,
    onChange,
    readOnly = false
}) => {
    const { theme, isBento } = useTheme();

    // Helper to force-shuffle items on presentation so the question never starts in solved order
    const getInitialOrder = (items: string[]) => {
        if (!items || items.length <= 1) return items || [];
        if (submitted) return items; // Keep submitted order
        return shuffleOrderingItems(items, correctOrder);
    };

    const [prevInitialItems, setPrevInitialItems] = useState(initialItems);
    const [currentOrder, setCurrentOrder] = useState<string[]>(() => getInitialOrder(initialItems));
    const lastReportedOrder = useRef<string[] | null>(null);

    // Register each new initial order even if the student does not move any items.
    useEffect(() => {
        if (!submitted && currentOrder.length > 0 && lastReportedOrder.current !== currentOrder) {
            lastReportedOrder.current = currentOrder;
            onChange(currentOrder);
        }
    }, [currentOrder, onChange, submitted]);

    if (prevInitialItems !== initialItems) {
        setPrevInitialItems(initialItems);
        setCurrentOrder(getInitialOrder(initialItems));
    }

    const moveItem = (index: number, direction: 'up' | 'down') => {
        if (readOnly || submitted) return;
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= currentOrder.length) return;

        const newOrder = [...currentOrder];
        const [moved] = newOrder.splice(index, 1);
        newOrder.splice(targetIndex, 0, moved);

        setCurrentOrder(newOrder);
        lastReportedOrder.current = newOrder;
        onChange(newOrder);
    };

    return (
        <div className="space-y-3 w-full">
            <div className={`text-xs font-black uppercase tracking-wider mb-2 ${isBento ? 'text-black' : 'text-gray-400'}`}>
                Arrange items into the correct chronological or logical sequence:
            </div>

            <div className="space-y-2.5">
                {currentOrder.map((item, idx) => {
                    const isCorrectPosition = submitted && correctOrder && correctOrder[idx] === item;
                    const isWrongPosition = submitted && correctOrder && correctOrder[idx] !== item;

                    const itemClass = theme === 'bento'
                        ? isCorrectPosition
                            ? 'bg-[#bef264] border-2 border-black text-black shadow-[3px_3px_0px_#000]'
                            : isWrongPosition
                                ? 'bg-[#fecdd3] border-2 border-black text-black shadow-[3px_3px_0px_#000]'
                                : 'bg-white border-2 border-black text-black shadow-[3px_3px_0px_#000] hover:bg-[#fef9c3]'
                        : isCorrectPosition
                            ? 'bg-emerald-500/10 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                            : isWrongPosition
                                ? 'bg-red-500/10 border-red-500 text-red-900 dark:text-red-200'
                                : theme === 'dark'
                                    ? 'bg-[#0e1424] border border-white/10 hover:border-indigo-400/50 hover:bg-[#131b31] text-slate-100 shadow-sm'
                                    : 'bg-white border border-slate-200/90 hover:border-indigo-400 hover:bg-slate-50 text-slate-800 shadow-sm';

                    return (
                        <div
                            key={idx}
                            className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${itemClass}`}
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <span className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                                    theme === 'bento'
                                        ? 'bg-[#fde047] text-black border-2 border-black shadow-[1.5px_1.5px_0px_#000]'
                                        : theme === 'dark'
                                            ? 'bg-white/10 text-slate-200 border border-white/15'
                                            : 'bg-slate-100 text-slate-700 border border-slate-200/80'
                                }`}>
                                    {idx + 1}
                                </span>
                                <div className={`text-sm sm:text-base font-bold truncate ${theme === 'bento' ? 'text-black font-black' : theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                                    <MathRenderer text={item} />
                                </div>
                            </div>

                            {/* Actions / Feedback */}
                            <div className="flex items-center gap-1.5 shrink-0">
                                {submitted && correctOrder && (
                                    <span className={`p-1.5 rounded-lg ${
                                        isCorrectPosition
                                            ? (isBento ? 'text-black font-black' : 'text-emerald-500')
                                            : (isBento ? 'text-black font-black' : 'text-red-500')
                                    }`}>
                                        {isCorrectPosition ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                                    </span>
                                )}

                                {!readOnly && !submitted && (
                                    <>
                                        <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() => moveItem(idx, 'up')}
                                            className={`p-2 rounded-xl transition cursor-pointer disabled:opacity-30 ${
                                                isBento
                                                    ? 'bg-white border-2 border-black shadow-[2px_2px_0px_#000] hover:bg-[#fde047] text-black'
                                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10'
                                            }`}
                                            aria-label="Move Up"
                                        >
                                            <ArrowUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            disabled={idx === currentOrder.length - 1}
                                            onClick={() => moveItem(idx, 'down')}
                                            className={`p-2 rounded-xl transition cursor-pointer disabled:opacity-30 ${
                                                isBento
                                                    ? 'bg-white border-2 border-black shadow-[2px_2px_0px_#000] hover:bg-[#fde047] text-black'
                                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10'
                                            }`}
                                            aria-label="Move Down"
                                        >
                                            <ArrowDown className="w-3.5 h-3.5" />
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default OrderingQuestion;
