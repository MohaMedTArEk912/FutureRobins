import { useEffect, useState } from 'react';

export interface PwaDisplayState {
    /** True when running as an installed app (standalone, WCO, fullscreen, iOS home screen, or TWA). */
    isPwaStandalone: boolean;
    /** True when desktop Window Controls Overlay is active (custom titlebar area). */
    isWindowControlsOverlay: boolean;
}

const STANDALONE_QUERIES = [
    '(display-mode: standalone)',
    '(display-mode: window-controls-overlay)',
    '(display-mode: fullscreen)',
] as const;

export function detectPwaStandalone(): boolean {
    if (typeof window === 'undefined') return false;

    const matchesDisplayMode = STANDALONE_QUERIES.some(
        (query) => typeof window.matchMedia === 'function' && window.matchMedia(query).matches
    );
    const isIOSStandalone =
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    const isTrustedWebActivity =
        typeof document !== 'undefined' && document.referrer.startsWith('android-app://');

    return matchesDisplayMode || isIOSStandalone || isTrustedWebActivity;
}

export function detectWindowControlsOverlay(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(display-mode: window-controls-overlay)').matches;
}

export function syncPwaDocumentAttributes(): PwaDisplayState {
    const isPwaStandalone = detectPwaStandalone();
    const isWindowControlsOverlay = detectWindowControlsOverlay();

    if (typeof document !== 'undefined') {
        const root = document.documentElement;
        root.classList.toggle('pwa-standalone', isPwaStandalone);
        root.classList.toggle('pwa-wco', isWindowControlsOverlay);
        if (isPwaStandalone) {
            root.setAttribute('data-pwa', 'standalone');
        } else {
            root.removeAttribute('data-pwa');
        }
        if (isWindowControlsOverlay) {
            root.setAttribute('data-pwa-wco', 'true');
        } else {
            root.removeAttribute('data-pwa-wco');
        }
    }

    return { isPwaStandalone, isWindowControlsOverlay };
}

/**
 * React hook that reactively tracks whether the app is running as an installed PWA
 * (including standalone, window-controls-overlay, fullscreen, iOS Add to Home Screen, and Android TWA).
 */
export function usePwaStandalone(): PwaDisplayState {
    const [state, setState] = useState<PwaDisplayState>(() => ({
        isPwaStandalone: detectPwaStandalone(),
        isWindowControlsOverlay: detectWindowControlsOverlay(),
    }));

    useEffect(() => {
        const update = () => {
            const next = syncPwaDocumentAttributes();
            setState((prev) =>
                prev.isPwaStandalone === next.isPwaStandalone &&
                prev.isWindowControlsOverlay === next.isWindowControlsOverlay
                    ? prev
                    : next
            );
        };

        update();

        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return;
        }

        const mediaLists = STANDALONE_QUERIES.map((q) => window.matchMedia(q));
        mediaLists.forEach((mql) => {
            if (typeof mql.addEventListener === 'function') {
                mql.addEventListener('change', update);
            } else if (typeof mql.addListener === 'function') {
                mql.addListener(update);
            }
        });

        window.addEventListener('appinstalled', update);

        return () => {
            mediaLists.forEach((mql) => {
                if (typeof mql.removeEventListener === 'function') {
                    mql.removeEventListener('change', update);
                } else if (typeof mql.removeListener === 'function') {
                    mql.removeListener(update);
                }
            });
            window.removeEventListener('appinstalled', update);
        };
    }, []);

    return state;
}

export default usePwaStandalone;
