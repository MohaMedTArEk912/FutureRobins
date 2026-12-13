import type { NavigateFunction } from 'react-router-dom';

/**
 * Safely returns to the previous in-app route without getting trapped when
 * `window.history.length > 1` holds an external or `about:blank` entry
 * (common in mobile device simulators, iframes, direct links, and PWAs).
 */
export function navigateBackSafely(
    navigate: NavigateFunction,
    fallbackPath = '/'
): void {
    if (typeof window === 'undefined') {
        navigate(fallbackPath);
        return;
    }

    const state = window.history.state as { idx?: unknown } | null;
    const historyIdx = typeof state?.idx === 'number' ? state.idx : 0;

    if (historyIdx > 0) {
        const beforeHref = window.location.href;
        navigate(-1);
        window.setTimeout(() => {
            if (window.location.href === beforeHref) {
                navigate(fallbackPath, { replace: true });
            }
        }, 140);
    } else {
        navigate(fallbackPath, { replace: true });
    }
}

/** Accept only a route inside Future Robins, including its query and fragment. */
export function getAuthReturnPath(value: unknown): string | null {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
        return null;
    }
    try {
        const home = 'https://future-robins.invalid';
        const target = new URL(value, home);
        if (target.origin !== home || /^(\/login|\/register|\/verify-email|\/forgot-password)\/?$/i.test(target.pathname)) {
            return null;
        }
        return target.pathname + target.search + target.hash;
    } catch {
        return null;
    }
}

export function consumeAuthReturnPath(routerPath?: unknown): string | null {
    let storedPath: string | null = null;
    try {
        storedPath = sessionStorage.getItem('redirectAfterLogin');
        sessionStorage.removeItem('redirectAfterLogin');
        sessionStorage.removeItem('suppressRedirectAfterLogin');
    } catch {
        // The router state still works if storage is blocked in a mail browser.
    }
    return getAuthReturnPath(routerPath) ?? getAuthReturnPath(storedPath);
}
