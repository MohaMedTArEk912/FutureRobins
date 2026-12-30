import React, { useEffect, useState } from 'react';
import { RefreshCw, Sparkles, X, ArrowUpCircle } from 'lucide-react';
import { isPwaSessionRoute, pwaUpdater, type PwaUpdateState } from '../lib/pwaUpdater';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

interface PwaUpdatePromptProps {
    inline?: boolean;
}

const PwaUpdatePrompt: React.FC<PwaUpdatePromptProps> = ({ inline = false }) => {
    const [pwaState, setPwaState] = useState<PwaUpdateState>(() => pwaUpdater.getState());
    const [isUpdating, setIsUpdating] = useState(false);
    const location = useLocation();
    const { isBento } = useTheme();
    const { tx } = useLanguage();

    useEffect(() => {
        const unsubscribe = pwaUpdater.subscribe((state) => {
            setPwaState(state);
        });
        return () => unsubscribe();
    }, []);

    const handleUpdate = async () => {
        try {
            setIsUpdating(true);
            await pwaUpdater.updateApp();
        } catch (err) {
            console.error('Update failed:', err);
            setIsUpdating(false);
        }
    };

    const handleDismiss = () => {
        pwaUpdater.dismissRefresh();
    };

    if (!pwaState.needRefresh || isPwaSessionRoute(location.pathname)) {
        return null;
    }

    return (
        <aside
            aria-label={tx('Application update available', 'تحديث جديد للتطبيق')}
            className={
                inline
                    ? 'pointer-events-auto w-full sm:w-auto animate-in slide-in-from-bottom-5 duration-300'
                    : 'fixed bottom-20 xl:bottom-6 start-3 end-3 sm:start-auto sm:end-6 z-[100] animate-in slide-in-from-bottom-5 duration-300 pb-safe'
            }
        >
            <div
                className={`p-3.5 sm:p-4 rounded-2xl max-w-full sm:max-w-md flex flex-col sm:flex-row items-stretch sm:items-center gap-3 ${
                    isBento
                        ? 'bg-white text-black border-[3px] border-black shadow-[5px_5px_0_#000]'
                        : 'bg-[#141210] text-[#f5f3ec] border-[1.5px] border-[#bef264]/45 shadow-[0_8px_0_#050504]'
                }`}
            >
                <div className="flex items-center gap-3">
                    <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 relative ${
                            isBento
                                ? 'bg-[#bef264] text-black border-2 border-black shadow-[2px_2px_0_#000]'
                                : 'bg-[#192211] text-[#bef264] border border-[#bef264]/40'
                        }`}
                    >
                        <ArrowUpCircle className={`w-5 h-5 ${isUpdating ? 'animate-spin' : ''}`} aria-hidden="true" />
                        <Sparkles className="w-3 h-3 text-[#fde047] absolute -top-1 -end-1" aria-hidden="true" />
                    </div>

                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-xs sm:text-sm font-black uppercase tracking-tight">
                                {tx('Update Ready', 'تحديث جاهز')}
                            </h3>
                            <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                    isBento
                                        ? 'bg-[#fde047] text-black border border-black'
                                        : 'bg-[#bef264]/15 text-[#bef264]'
                                }`}
                            >
                                {tx('New', 'جديد')}
                            </span>
                        </div>
                        <p className={`text-[11px] sm:text-xs font-medium leading-snug mt-0.5 ${isBento ? 'text-slate-700' : 'text-[#b5aea4]'}`}>
                            {tx('Reload to get the latest improvements and fixes.', 'حدّث الآن للحصول على أحدث التحسينات والإصلاحات.')}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={handleDismiss}
                        className={`sm:hidden min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl cursor-pointer ${
                            isBento
                                ? 'bg-white hover:bg-[#fecdd3] text-black border-2 border-black'
                                : 'bg-[#1c1917] text-[#a8a29e] hover:text-white border border-[#2f2a24]'
                        }`}
                        aria-label={tx('Dismiss update banner', 'إغلاق إشعار التحديث')}
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex items-center gap-2 sm:shrink-0 justify-end">
                    <button
                        type="button"
                        onClick={() => void handleUpdate()}
                        disabled={isUpdating}
                        className={`flex-1 sm:flex-initial min-h-11 sm:min-h-10 px-4 py-2 rounded-xl font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                            isBento
                                ? 'bg-[#bef264] hover:bg-[#a3e635] text-black border-2 border-black shadow-[2px_2px_0_#000]'
                                : 'bg-[#bef264] hover:bg-[#d2fa8a] text-[#0a0908]'
                        }`}
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} aria-hidden="true" />
                        <span>{isUpdating ? tx('Updating...', 'جاري التحديث...') : tx('Update Now', 'تحديث الآن')}</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleDismiss}
                        className={`hidden sm:inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                            isBento
                                ? 'bg-white hover:bg-[#fecdd3] text-black border-2 border-black'
                                : 'bg-[#1c1917] text-[#a8a29e] hover:text-white border border-[#2f2a24]'
                        }`}
                        title={tx('Dismiss', 'إغلاق')}
                        aria-label={tx('Dismiss update notification', 'إغلاق إشعار التحديث')}
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </aside>
    );
};

export default PwaUpdatePrompt;
