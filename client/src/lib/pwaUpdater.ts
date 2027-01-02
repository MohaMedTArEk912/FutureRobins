export interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaUpdateState {
    needRefresh: boolean;
    offlineReady: boolean;
    checking: boolean;
    lastChecked: Date | null;
    registration: ServiceWorkerRegistration | null;
    canInstall: boolean;
    isInstalled: boolean;
    isIOS: boolean;
}

type UpdateListener = (state: PwaUpdateState) => void;

export function isPwaSessionRoute(path: string): boolean {
    return /^\/(?:login|register|verify-email|forgot-password)\/?$/i.test(path) ||
        path.startsWith('/quiz/') || path.startsWith('/game/vs') || path.startsWith('/challenge/') ||
        path.startsWith('/live-arena/room/');
}

class PwaUpdater {
    private listeners: Set<UpdateListener> = new Set();
    private deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
    private state: PwaUpdateState = {
        needRefresh: false,
        offlineReady: false,
        checking: false,
        lastChecked: null,
        registration: null,
        canInstall: false,
        isInstalled: false,
        isIOS: false,
    };
    private periodicCheckInterval: number | null = null;
    private initialized = false;
    private refreshing = false;

    public init() {
        if (this.initialized || typeof window === 'undefined') return;
        this.initialized = true;

        const isStandalone =
            window.matchMedia('(display-mode: standalone)').matches ||
            window.matchMedia('(display-mode: window-controls-overlay)').matches ||
            window.matchMedia('(display-mode: fullscreen)').matches ||
            (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
            document.referrer.startsWith('android-app://');
        const ua = window.navigator.userAgent.toLowerCase();
        const isIPadOS =
            window.navigator.platform === 'MacIntel' &&
            typeof window.navigator.maxTouchPoints === 'number' &&
            window.navigator.maxTouchPoints > 1;
        const isIOSDevice =
            (/iphone|ipad|ipod/.test(ua) || isIPadOS) &&
            !(window as unknown as { MSStream?: unknown }).MSStream;

        this.setState({
            isInstalled: isStandalone,
            isIOS: isIOSDevice,
            canInstall: isIOSDevice && !isStandalone,
        });

        window.addEventListener('beforeinstallprompt', (e: Event) => {
            e.preventDefault();
            this.deferredInstallPrompt = e as BeforeInstallPromptEvent;
            this.setState({ canInstall: true });
        });

        window.addEventListener('appinstalled', () => {
            this.deferredInstallPrompt = null;
            this.setState({ canInstall: false, isInstalled: true });
        });

        if ('serviceWorker' in navigator) {
            const workers = navigator.serviceWorker;
            let hadController = Boolean(workers.controller);

            workers.addEventListener('controllerchange', () => {
                if (hadController && workers.controller) {
                    this.reloadAfterServiceWorkerUpdate();
                }
                hadController = Boolean(workers.controller);
            });

            // Register directly instead of using Workbox's auto-reload client;
            // every forced refresh must respect an in-progress quiz or form.
            if (import.meta.env.PROD) {
                void workers.register(`${import.meta.env.BASE_URL}sw.js`).then((registration) => {
                    this.setState({
                        registration,
                        lastChecked: new Date(),
                        needRefresh: this.state.needRefresh || Boolean(registration.waiting),
                    });
                    this.setupUpdateTriggers(registration);
                    void workers.ready.then(() => this.setState({ offlineReady: true }));
                }).catch((error: unknown) => {
                    console.debug('[PWA] Service Worker registration skipped:', error);
                });
            } else {
                // In dev mode, clean up any lingering service worker from prior preview builds
                // so it never intercepts Vite HMR or causes ERR_CACHE_READ_FAILURE.
                void workers.getRegistrations().then((regs) => {
                    regs.forEach((reg) => {
                        void reg.unregister();
                    });
                });
            }

            this.setupChunkErrorRecovery();
        }
    }

    private reloadAfterServiceWorkerUpdate() {
        if (this.refreshing || this.deferReloadDuringSession()) return;

        const key = 'sw_auto_reload_timestamp';
        const now = Date.now();
        try {
            const lastReload = Number(sessionStorage.getItem(key));
            if (lastReload && now - lastReload <= 15000) return;
            sessionStorage.setItem(key, now.toString());
        } catch {
            // The in-memory guard still prevents duplicate updates.
        }
        this.reloadPage();
    }

    private deferReloadDuringSession(): boolean {
        if (!isPwaSessionRoute(window.location.pathname)) return false;
        this.setState({ needRefresh: true });
        return true;
    }

    private reloadPage() {
        if (this.refreshing) return;
        this.refreshing = true;
        window.location.reload();
    }

    private setupUpdateTriggers(registration: ServiceWorkerRegistration) {
        // 1. Periodic background check every 20 minutes
        if (this.periodicCheckInterval) {
            window.clearInterval(this.periodicCheckInterval);
        }
        this.periodicCheckInterval = window.setInterval(() => {
            this.checkForUpdates();
        }, 20 * 60 * 1000);

        // 2. Check for updates on tab visibility change / app resume
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                this.checkForUpdates();
            }
        });

        // 3. Check for updates on window focus
        window.addEventListener('focus', () => {
            this.checkForUpdates();
        });

        // 4. Check for updates when coming back online
        window.addEventListener('online', () => {
            this.checkForUpdates();
        });

        // An update might already be installing when register() resolves.
        const watchInstallingWorker = () => {
            const worker = registration.installing;
            if (!worker) return;
            const checkInstalled = () => {
                if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                    this.setState({ needRefresh: true });
                }
            };
            worker.addEventListener('statechange', checkInstalled);
            checkInstalled();
        };
        registration.addEventListener('updatefound', watchInstallingWorker);
        watchInstallingWorker();
    }

    /**
     * Catches Vite ChunkLoadErrors when old chunk hashes no longer exist after a deploy
     */
    private setupChunkErrorRecovery() {
        const handleChunkError = (errorMsg: string) => {
            const isChunkLoadError = 
                errorMsg.includes('Failed to fetch dynamically imported module') ||
                errorMsg.includes('Loading chunk') ||
                errorMsg.includes('Importing a module script failed');

            if (!isChunkLoadError || this.refreshing || this.deferReloadDuringSession()) return;

            const key = 'chunk_reload_timestamp';
            const now = Date.now();
            try {
                const lastReload = Number(sessionStorage.getItem(key));
                // Prevent an infinite refresh if the same script is still missing.
                if (lastReload && now - lastReload <= 10000) return;
                sessionStorage.setItem(key, now.toString());
            } catch {
                // Without persistent state, allow only an explicit refresh.
                this.setState({ needRefresh: true });
                return;
            }
            this.reloadPage();
        };

        window.addEventListener('error', (event) => {
            if (event.message) {
                handleChunkError(event.message);
            }
        });

        window.addEventListener('unhandledrejection', (event) => {
            const reason = event.reason?.message || event.reason?.toString() || '';
            handleChunkError(reason);
        });
    }

    public async promptInstall(): Promise<'accepted' | 'dismissed' | 'ios' | 'unavailable'> {
        if (this.state.isInstalled) return 'unavailable';
        if (this.deferredInstallPrompt) {
            const promptEvent = this.deferredInstallPrompt;
            // Per BeforeInstallPromptEvent spec, a deferred prompt can only be consumed once.
            this.deferredInstallPrompt = null;
            try {
                await promptEvent.prompt();
                const { outcome } = await promptEvent.userChoice;
                if (outcome === 'accepted') {
                    this.setState({ canInstall: false, isInstalled: true });
                } else {
                    this.setState({ canInstall: false });
                }
                return outcome;
            } catch (err) {
                console.warn('[PWA] Install prompt failed:', err);
                this.setState({ canInstall: false });
                return 'dismissed';
            }
        }
        if (this.state.isIOS) {
            return 'ios';
        }
        return 'unavailable';
    }

    public async checkForUpdates(): Promise<boolean> {
        if (!navigator.onLine) {
            return false;
        }

        let reg = this.state.registration;
        if (!reg && 'serviceWorker' in navigator) {
            try {
                reg = (await navigator.serviceWorker.getRegistration()) || null;
                if (reg) this.setState({ registration: reg });
            } catch {
                // ignore
            }
        }

        if (!reg) {
            this.setState({ lastChecked: new Date() });
            return false;
        }

        try {
            this.setState({ checking: true });
            await reg.update();
            const hasWaiting = Boolean(reg.waiting);
            this.setState({
                checking: false,
                lastChecked: new Date(),
                needRefresh: this.state.needRefresh || hasWaiting,
            });
            return this.state.needRefresh || hasWaiting;
        } catch (err) {
            console.debug('[PWA] Background update check error:', err);
            this.setState({ checking: false, lastChecked: new Date() });
            return false;
        }
    }

    public async updateApp() {
        if (this.deferReloadDuringSession()) return;

        const waiting = this.state.registration?.waiting;
        if (waiting) {
            try {
                waiting.postMessage({ type: 'SKIP_WAITING' });
                // Give controllerchange a brief moment to trigger clean reload before forcing
                await new Promise((resolve) => window.setTimeout(resolve, 600));
            } catch {
                // Fall through to reload
            }
        }
        this.reloadPage();
    }

    public subscribe(listener: UpdateListener): () => void {
        this.listeners.add(listener);
        listener(this.state);
        return () => {
            this.listeners.delete(listener);
        };
    }

    public getState(): PwaUpdateState {
        return this.state;
    }

    public dismissRefresh() {
        this.setState({ needRefresh: false });
    }

    private setState(partialState: Partial<PwaUpdateState>) {
        this.state = { ...this.state, ...partialState };
        this.listeners.forEach(listener => listener(this.state));
    }
}

export const pwaUpdater = new PwaUpdater();
