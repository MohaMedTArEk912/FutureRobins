import React, { useEffect, useState } from 'react';
import { WifiOff, Wifi } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

/**
 * Compact, native-feeling connectivity pill that alerts the user when offline
 * and briefly confirms when connection is restored.
 */
const PwaOfflineBanner: React.FC = () => {
    const { isBento } = useTheme();
    const { tx } = useLanguage();
    const [isOnline, setIsOnline] = useState<boolean>(() =>
        typeof navigator !== 'undefined' ? navigator.onLine : true
    );
    const [justReconnected, setJustReconnected] = useState(false);

    useEffect(() => {
        let timer: number | undefined;

        const handleOffline = () => {
            if (timer) window.clearTimeout(timer);
            setJustReconnected(false);
            setIsOnline(false);
        };

        const handleOnline = () => {
            setIsOnline(true);
            setJustReconnected(true);
            timer = window.setTimeout(() => {
                setJustReconnected(false);
            }, 3000);
        };

        window.addEventListener('offline', handleOffline);
        window.addEventListener('online', handleOnline);

        return () => {
            if (timer) window.clearTimeout(timer);
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('online', handleOnline);
        };
    }, []);

    if (isOnline && !justReconnected) {
        return null;
    }

    return (
        <div
            role="status"
            aria-live="polite"
            className="fixed top-16 left-1/2 -translate-x-1/2 z-[85] pointer-events-none pt-safe animate-in fade-in slide-in-from-top-2 duration-200"
        >
            <div
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-black tracking-tight shadow-lg ${
                    !isOnline
                        ? isBento
                            ? 'bg-[#fecdd3] text-black border-2 border-black shadow-[3px_3px_0_#000]'
                            : 'bg-[#1f1215] text-[#fda4af] border border-[#fb7185]/45'
                        : isBento
                            ? 'bg-[#bef264] text-black border-2 border-black shadow-[3px_3px_0_#000]'
                            : 'bg-[#142012] text-[#bef264] border border-[#bef264]/45'
                }`}
            >
                {!isOnline ? (
                    <>
                        <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{tx('You are offline', 'أنت غير متصل بالإنترنت')}</span>
                    </>
                ) : (
                    <>
                        <Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{tx('Back online', 'رجع الاتصال بالإنترنت')}</span>
                    </>
                )}
            </div>
        </div>
    );
};

export default PwaOfflineBanner;
