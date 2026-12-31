import React, { useState, useMemo, useCallback, useEffect, useLayoutEffect, useRef, useId } from 'react';
import {
    Maximize2,
    Minimize2,
    RotateCcw,
    ArrowLeft,
    ArrowRight,
    SlidersHorizontal,
    LayoutGrid,
    ChevronDown,
    type LucideIcon
} from 'lucide-react';
import {
    readBentoWorkspacePrefs,
    writeBentoWorkspacePrefs,
    createDefaultBentoPrefs,
    sanitizeBentoWorkspacePrefs,
    hasCustomBentoPrefs,
    packBentoMosaicCards,
    type BentoRoleScope,
    type BentoCardSizeTier,
    type BentoWorkspacePrefs
} from '../../utils/bentoWorkspacePrefs';
import { api } from '../../lib/api';
import { useOptionalLanguage } from '../../context/LanguageContext';
import './workspaceMotion.css';

export type BentoAccentTone = 'yellow' | 'lime' | 'sky' | 'peach' | 'violet' | 'rose' | 'teal' | 'slate';

export interface BentoQuickMetric {
    label?: string;
    value: string | number;
}

export interface BentoCardQuickAction {
    label: string;
    onClick?: () => void;
    variant?: 'primary' | 'secondary';
    disabled?: boolean;
}

export interface BentoModuleDefinition {
    id: string;
    title: string;
    shortTitle?: string;
    subtitle: string;
    category?: string;
    icon: LucideIcon;
    accent: BentoAccentTone;
    defaultWeight?: BentoCardSizeTier;
    badge?: string | number;
    badgeAlert?: boolean;
    metrics?: BentoQuickMetric[];
    inlineAction?: BentoCardQuickAction;
    renderPreview: (helpers: {
        openCenterTab: () => void;
        closePreview: () => void;
    }) => React.ReactNode;
    renderWorkspace: () => React.ReactNode;
    workspaceClassName?: string;
}

export interface AdaptiveBentoWorkspaceProps {
    scope: BentoRoleScope;
    userId: string;
    isBento: boolean;
    modules: BentoModuleDefinition[];
    activeModuleId: string | null;
    onActiveModuleChange: (moduleId: string | null) => void;
    mosaicHeaderSlot?: React.ReactNode;
    workspaceToolbarSlot?: React.ReactNode;
    showInternalSlimRail?: boolean;
    slimRailHeaderSlot?: React.ReactNode;
    slimRailFooterSlot?: React.ReactNode;
}

function BentoPreviewContent({
    renderPreview,
    openCenterTab,
    closePreview
}: { renderPreview: BentoModuleDefinition['renderPreview'] } & Parameters<BentoModuleDefinition['renderPreview']>[0]) {
    return renderPreview({ openCenterTab, closePreview });
}

const BENTO_ACCENT_STYLES: Record<BentoAccentTone, {
    iconBg: string;
    cardTint: string;
    previewBanner: string;
    noirBorder: string;
    noirIcon: string;
}> = {
    yellow: {
        iconBg: 'bg-[#fde047]',
        cardTint: 'bg-[#fefce8]',
        previewBanner: 'bg-[#fef08a]',
        noirBorder: 'border-t-[#fde047]',
        noirIcon: 'bg-[#fde047]/15 text-[#fde047] border-[#fde047]/30'
    },
    lime: {
        iconBg: 'bg-[#bef264]',
        cardTint: 'bg-[#f7fee7]',
        previewBanner: 'bg-[#bef264]',
        noirBorder: 'border-t-[#bef264]',
        noirIcon: 'bg-[#bef264]/15 text-[#bef264] border-[#bef264]/30'
    },
    sky: {
        iconBg: 'bg-[#93c5fd]',
        cardTint: 'bg-[#f0f9ff]',
        previewBanner: 'bg-[#bae6fd]',
        noirBorder: 'border-t-[#93c5fd]',
        noirIcon: 'bg-[#93c5fd]/15 text-[#93c5fd] border-[#93c5fd]/30'
    },
    peach: {
        iconBg: 'bg-[#fdba74]',
        cardTint: 'bg-[#fff7ed]',
        previewBanner: 'bg-[#fed7aa]',
        noirBorder: 'border-t-[#fdba74]',
        noirIcon: 'bg-[#fdba74]/15 text-[#fdba74] border-[#fdba74]/30'
    },
    violet: {
        iconBg: 'bg-[#c4b5fd]',
        cardTint: 'bg-[#f5f3ff]',
        previewBanner: 'bg-[#ddd6fe]',
        noirBorder: 'border-t-[#c4b5fd]',
        noirIcon: 'bg-[#c4b5fd]/15 text-[#c4b5fd] border-[#c4b5fd]/30'
    },
    rose: {
        iconBg: 'bg-[#fda4af]',
        cardTint: 'bg-[#fff1f2]',
        previewBanner: 'bg-[#fecdd3]',
        noirBorder: 'border-t-[#fda4af]',
        noirIcon: 'bg-[#fda4af]/15 text-[#fda4af] border-[#fda4af]/30'
    },
    teal: {
        iconBg: 'bg-[#5eead4]',
        cardTint: 'bg-[#f0fdfa]',
        previewBanner: 'bg-[#99f6e4]',
        noirBorder: 'border-t-[#5eead4]',
        noirIcon: 'bg-[#5eead4]/15 text-[#5eead4] border-[#5eead4]/30'
    },
    slate: {
        iconBg: 'bg-[#e2e8f0]',
        cardTint: 'bg-white',
        previewBanner: 'bg-[#e2e8f0]',
        noirBorder: 'border-t-[#a8a29e]',
        noirIcon: 'bg-[#f5f3ec]/10 text-[#f5f3ec] border-[#f5f3ec]/20'
    }
};

const TIER_LABELS: Record<BentoCardSizeTier, string> = {
    sm: 'S',
    md: 'M',
    lg: 'L',
    xl: 'XL'
};

const SM_SPAN_12_CLASSES: Record<number, string> = {
    2: 'sm:[grid-column:span_2_/_span_2]',
    3: 'sm:[grid-column:span_3_/_span_3]',
    4: 'sm:[grid-column:span_4_/_span_4]',
    5: 'sm:[grid-column:span_5_/_span_5]',
    6: 'sm:[grid-column:span_6_/_span_6]',
    7: 'sm:[grid-column:span_7_/_span_7]',
    8: 'sm:[grid-column:span_8_/_span_8]',
    9: 'sm:[grid-column:span_9_/_span_9]',
    10: 'sm:[grid-column:span_10_/_span_10]',
    12: 'sm:[grid-column:span_12_/_span_12]'
};

const LG_SPAN_24_CLASSES: Record<number, string> = {
    4: 'lg:[grid-column:span_4_/_span_4]',
    5: 'lg:[grid-column:span_5_/_span_5]',
    6: 'lg:[grid-column:span_6_/_span_6]',
    7: 'lg:[grid-column:span_7_/_span_7]',
    8: 'lg:[grid-column:span_8_/_span_8]',
    9: 'lg:[grid-column:span_9_/_span_9]',
    10: 'lg:[grid-column:span_10_/_span_10]',
    11: 'lg:[grid-column:span_11_/_span_11]',
    12: 'lg:[grid-column:span_12_/_span_12]',
    13: 'lg:[grid-column:span_13_/_span_13]',
    14: 'lg:[grid-column:span_14_/_span_14]',
    15: 'lg:[grid-column:span_15_/_span_15]',
    16: 'lg:[grid-column:span_16_/_span_16]',
    17: 'lg:[grid-column:span_17_/_span_17]',
    18: 'lg:[grid-column:span_18_/_span_18]',
    19: 'lg:[grid-column:span_19_/_span_19]',
    20: 'lg:[grid-column:span_20_/_span_20]',
    24: 'lg:[grid-column:span_24_/_span_24]'
};

export const AdaptiveBentoWorkspace: React.FC<AdaptiveBentoWorkspaceProps> = ({
    scope,
    userId,
    isBento,
    modules,
    activeModuleId,
    onActiveModuleChange,
    mosaicHeaderSlot,
    workspaceToolbarSlot,
    showInternalSlimRail = false,
    slimRailHeaderSlot,
    slimRailFooterSlot
}) => {
    const lang = useOptionalLanguage();
    const isArabic = lang?.isArabic ?? false;
    const tx = useCallback(
        (enText: string, arEgText: string) => (lang ? lang.tx(enText, arEgText) : enText),
        [lang]
    );
    const bentoMono = isBento && !isArabic ? 'font-mono' : '';
    const focusRingClass = isBento
        ? 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black'
        : 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bef264]';

    const defaultIds = useMemo(() => modules.map(m => m.id), [modules]);
    const prefsOwnerKey = `${scope}:${userId}`;

    const [prefsState, setPrefsState] = useState<{
        ownerKey: string;
        prefs: BentoWorkspacePrefs;
    }>(() => ({
        ownerKey: prefsOwnerKey,
        prefs: readBentoWorkspacePrefs(scope, userId, defaultIds)
    }));

    const prefs = useMemo(() => {
        if (prefsState.ownerKey !== prefsOwnerKey) {
            return readBentoWorkspacePrefs(scope, userId, defaultIds);
        }
        return prefsState.prefs;
    }, [prefsState, prefsOwnerKey, scope, userId, defaultIds]);

    const syncTimerRef = useRef<number | null>(null);
    const defaultIdsRef = useRef(defaultIds);
    useEffect(() => {
        defaultIdsRef.current = defaultIds;
    }, [defaultIds]);

    const scheduleRemoteSync = useCallback((next: BentoWorkspacePrefs) => {
        if (!userId) return;
        if (syncTimerRef.current) {
            window.clearTimeout(syncTimerRef.current);
        }
        syncTimerRef.current = window.setTimeout(() => {
            syncTimerRef.current = null;
            void api.saveWorkspaceLayout(scope, next as unknown as Record<string, unknown>).catch(() => {
                // Keep cookie/localStorage copy even when offline
            });
        }, 400);
    }, [scope, userId]);

    useEffect(() => {
        if (!userId) return;
        let cancelled = false;

        void api.getWorkspaceLayout(scope).then(({ layout }) => {
            if (cancelled) return;
            const ids = defaultIdsRef.current;
            const localPrefs = readBentoWorkspacePrefs(scope, userId, ids);

            if (layout) {
                const remotePrefs = sanitizeBentoWorkspacePrefs(
                    layout as Partial<BentoWorkspacePrefs>,
                    ids
                );
                const localTs = localPrefs.updatedAt || 0;
                const remoteTs = remotePrefs.updatedAt || 0;

                if (remoteTs > localTs || (!hasCustomBentoPrefs(localPrefs) && hasCustomBentoPrefs(remotePrefs))) {
                    writeBentoWorkspacePrefs(scope, userId, remotePrefs);
                    setPrefsState({ ownerKey: prefsOwnerKey, prefs: remotePrefs });
                    return;
                }
            }

            if (hasCustomBentoPrefs(localPrefs)) {
                const stamped: BentoWorkspacePrefs = {
                    ...localPrefs,
                    updatedAt: localPrefs.updatedAt || Date.now()
                };
                writeBentoWorkspacePrefs(scope, userId, stamped);
                void api.saveWorkspaceLayout(scope, stamped as unknown as Record<string, unknown>).catch(() => {});
            }
        }).catch(() => {});

        return () => {
            cancelled = true;
            if (syncTimerRef.current) {
                window.clearTimeout(syncTimerRef.current);
                syncTimerRef.current = null;
            }
        };
    }, [scope, userId, prefsOwnerKey]);

    const updatePrefs = useCallback((updater: (prev: BentoWorkspacePrefs) => BentoWorkspacePrefs) => {
        let nextToSync: BentoWorkspacePrefs | null = null;
        setPrefsState(prevState => {
            const current = prevState.ownerKey === prefsOwnerKey
                ? prevState.prefs
                : readBentoWorkspacePrefs(scope, userId, defaultIds);
            const updated = updater(current);
            const next: BentoWorkspacePrefs = {
                ...updated,
                updatedAt: Date.now()
            };
            writeBentoWorkspacePrefs(scope, userId, next);
            nextToSync = next;
            return { ownerKey: prefsOwnerKey, prefs: next };
        });
        if (nextToSync) {
            scheduleRemoteSync(nextToSync);
        }
    }, [prefsOwnerKey, scope, userId, defaultIds, scheduleRemoteSync]);

    const [isArranging, setIsArranging] = useState(false);
    const [{ open: previewModuleId, closing: closingPreviewId }, setPreview] = useState<{
        open: string | null;
        closing: string | null;
    }>({ open: null, closing: null });
    const [layoutClicks, setLayoutClicks] = useState<BentoWorkspacePrefs['clicks'] | null>(null);
    const previewIdPrefix = useId();
    const [draggedId, setDraggedId] = useState<string | null>(null);
    const [dragOverId, setDragOverId] = useState<string | null>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const viewTransitionRef = useRef<ViewTransition | null>(null);
    const prevActiveModuleIdRef = useRef<string | null>(activeModuleId);
    const transitionHandledFocusRef = useRef(false);
    const pendingCommitRef = useRef<{
        moduleId: string | null;
        resolve: () => void;
    } | null>(null);

    useLayoutEffect(() => {
        const pending = pendingCommitRef.current;
        if (pending?.moduleId === activeModuleId) {
            transitionHandledFocusRef.current = true;
            pending.resolve();
        } else {
            const prevId = prevActiveModuleIdRef.current;
            if (prevId !== activeModuleId && !transitionHandledFocusRef.current) {
                if (!activeModuleId && prevId) {
                    const tile = stageRef.current?.querySelector<HTMLElement>(
                        `[data-bento-motion-tile="${CSS.escape(prevId)}"]`
                    );
                    if (tile) {
                        tile.scrollIntoView({ block: 'nearest', behavior: 'instant' });
                        tile.querySelector<HTMLElement>('[data-bento-motion-focus]')?.focus({ preventScroll: true });
                    }
                } else if (activeModuleId) {
                    const panel = stageRef.current?.querySelector<HTMLElement>('[data-bento-motion-panel]');
                    panel?.querySelector<HTMLElement>('[data-bento-motion-focus]')?.focus({ preventScroll: true });
                }
            }
            transitionHandledFocusRef.current = false;
        }
        prevActiveModuleIdRef.current = activeModuleId;
    }, [activeModuleId]);

    const moduleMap = useMemo(
        () => new Map(modules.map(m => [m.id, m])),
        [modules]
    );

    const recordCardUsage = useCallback((moduleId: string, weight = 1) => {
        updatePrefs(prev => ({
            ...prev,
            clicks: {
                ...prev.clicks,
                [moduleId]: Math.min(9999, (prev.clicks[moduleId] || 0) + weight)
            }
        }));
    }, [updatePrefs]);

    const openPreviewStage = useCallback((moduleId: string) => {
        if (moduleId !== previewModuleId) {
            // Persist activity without moving the card under the pointer.
            setLayoutClicks(previous => previous ?? prefs.clicks);
            recordCardUsage(moduleId, 1);
        }
        setPreview(previous => ({
            open: previous.open === moduleId ? null : moduleId,
            closing: previous.open
        }));
    }, [prefs.clicks, previewModuleId, recordCardUsage]);

    const closePreview = useCallback(() => {
        if (!previewModuleId) return;
        document.getElementById(`${previewIdPrefix}-${previewModuleId}-toggle`)?.focus({ preventScroll: true });
        setPreview({ open: null, closing: previewModuleId });
    }, [previewIdPrefix, previewModuleId]);

    useEffect(() => {
        if (!closingPreviewId) return;
        const timeout = window.setTimeout(() => {
            setPreview(previous => previous.closing === closingPreviewId
                ? { ...previous, closing: null }
                : previous);
        }, 320);
        return () => window.clearTimeout(timeout);
    }, [closingPreviewId]);

    const changeWorkspace = (nextId: string | null, usageWeight = 2, originCard?: HTMLElement) => {
        const update = () => {
            if (nextId) recordCardUsage(nextId, usageWeight);
            setPreview({ open: null, closing: null });
            setLayoutClicks(null);
            onActiveModuleChange(nextId);
        };

        const running = viewTransitionRef.current;
        if (running) {
            running.skipTransition();
            void running.updateCallbackDone.then(update, update);
            return;
        }

        const findPanel = () => stageRef.current?.querySelector<HTMLElement>('[data-bento-motion-panel]');
        const findTile = (id: string) =>
            stageRef.current?.querySelector<HTMLElement>(`[data-bento-motion-tile="${CSS.escape(id)}"]`);
        const source = originCard ?? (activeModuleId ? findPanel() : nextId ? findTile(nextId) : undefined);
        if (
            nextId === activeModuleId || !source || !document.startViewTransition ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
            update();
            return;
        }

        let destination: HTMLElement | undefined | null;
        const outgoingPanel = originCard && activeModuleId && nextId ? findPanel() : null;
        let outgoingCard: HTMLElement | undefined;
        const root = document.documentElement;
        root.setAttribute('data-bento-workspace-motion', nextId ? (activeModuleId ? 'switch' : 'open') : 'close');
        source.style.setProperty('view-transition-name', 'bento-workspace');
        outgoingPanel?.style.setProperty('view-transition-name', 'bento-workspace-outgoing');

        const transition = document.startViewTransition(() => new Promise<void>((resolve) => {
            const settle = () => {
                window.clearTimeout(timeout);
                pendingCommitRef.current = null;
                resolve();
            };
            const timeout = window.setTimeout(settle, 250);
            // The admin URL update commits through React Router before the new snapshot is captured.
            pendingCommitRef.current = {
                moduleId: nextId,
                resolve: () => {
                    destination = nextId ? findPanel() : activeModuleId ? findTile(activeModuleId) : undefined;
                    if (outgoingPanel && activeModuleId) {
                        const cards = stageRef.current?.querySelectorAll<HTMLElement>(
                            `[data-bento-perimeter-card="${CSS.escape(activeModuleId)}"]`
                        );
                        outgoingCard = cards && Array.from(cards).find(card => card.getClientRects().length > 0);
                        outgoingCard?.style.setProperty('view-transition-name', 'bento-workspace-outgoing');
                    }
                    if (destination) {
                        destination.style.setProperty('view-transition-name', 'bento-workspace');
                        if (!nextId) destination.scrollIntoView({ block: 'nearest', behavior: 'instant' });
                        destination.querySelector<HTMLElement>('[data-bento-motion-focus]')?.focus({ preventScroll: true });
                    }
                    settle();
                }
            };
            update();
        }));

        viewTransitionRef.current = transition;
        void transition.ready.catch(() => {});
        const cleanup = () => {
            source.style.removeProperty('view-transition-name');
            destination?.style.removeProperty('view-transition-name');
            outgoingPanel?.style.removeProperty('view-transition-name');
            outgoingCard?.style.removeProperty('view-transition-name');
            root.removeAttribute('data-bento-workspace-motion');
            viewTransitionRef.current = null;
        };
        void transition.finished.then(cleanup, cleanup);
    };

    const openCenterStage = (moduleId: string, originCard?: HTMLElement) => changeWorkspace(moduleId, 2, originCard);
    const minimizeToMosaic = () => changeWorkspace(null);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            const tag = (e.target as HTMLElement | null)?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (previewModuleId) {
                closePreview();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [closePreview, previewModuleId]);

    const packedItems = useMemo(
        () => packBentoMosaicCards(
            modules.map(m => ({ id: m.id, defaultWeight: m.defaultWeight })),
            layoutClicks ? { ...prefs, clicks: layoutClicks } : prefs
        ),
        [layoutClicks, modules, prefs]
    );

    const handleSetMode = (mode: 'smart' | 'manual') => {
        if (mode === prefs.mode) return;
        setPreview({ open: null, closing: null });
        setLayoutClicks(null);
        updatePrefs(prev => ({
            ...prev,
            mode,
            order: mode === 'manual' ? packedItems.map(p => p.id) : prev.order
        }));
    };

    const handleSetSizeTier = (moduleId: string, tier: BentoCardSizeTier) => {
        updatePrefs(prev => ({
            ...prev,
            sizes: {
                ...prev.sizes,
                [moduleId]: tier
            }
        }));
    };

    const getTierAriaLabel = (tier: BentoCardSizeTier) => {
        switch (tier) {
            case 'sm': return tx('Small card size', 'حجم بطاقة صغير');
            case 'md': return tx('Medium card size', 'حجم بطاقة متوسط');
            case 'lg': return tx('Large card size', 'حجم بطاقة كبير');
            case 'xl': return tx('Extra large card size', 'حجم بطاقة كبير جداً');
        }
    };

    const handleMoveCard = (moduleId: string, delta: -1 | 1) => {
        const currentSequence = packedItems.map(i => i.id);
        const idx = currentSequence.indexOf(moduleId);
        const targetIdx = idx + delta;
        if (idx === -1 || targetIdx < 0 || targetIdx >= currentSequence.length) return;
        const nextOrder = [...currentSequence];
        const [moved] = nextOrder.splice(idx, 1);
        nextOrder.splice(targetIdx, 0, moved);
        updatePrefs(prev => ({
            ...prev,
            mode: 'manual',
            order: nextOrder
        }));
    };

    const handleDropReorder = (sourceId: string, targetId: string) => {
        if (!sourceId || !targetId || sourceId === targetId) return;
        const currentSequence = packedItems.map(i => i.id);
        const fromIdx = currentSequence.indexOf(sourceId);
        const toIdx = currentSequence.indexOf(targetId);
        if (fromIdx === -1 || toIdx === -1) return;
        const nextOrder = [...currentSequence];
        const [moved] = nextOrder.splice(fromIdx, 1);
        nextOrder.splice(toIdx, 0, moved);
        updatePrefs(prev => ({
            ...prev,
            mode: 'manual',
            order: nextOrder
        }));
    };

    const handleResetLayout = () => {
        const fresh = createDefaultBentoPrefs(defaultIds);
        writeBentoWorkspacePrefs(scope, userId, fresh);
        setPrefsState({ ownerKey: prefsOwnerKey, prefs: fresh });
        setIsArranging(false);
        setPreview({ open: null, closing: null });
        setLayoutClicks(null);
    };

    const activeModule = activeModuleId ? moduleMap.get(activeModuleId) ?? null : null;

    // =========================================================================
    // STAGE 3: CENTERED WORKSPACE TAB + PERIMETER MINI-CARDS
    // =========================================================================
    if (activeModule) {
        const otherPacked = packedItems.filter(p => p.id !== activeModule.id);
        const midpoint = Math.ceil(otherPacked.length / 2);
        const leftPerimeter = otherPacked.slice(0, midpoint);
        const rightPerimeter = otherPacked.slice(midpoint);
        const ActiveIcon = activeModule.icon;
        const activeTone = BENTO_ACCENT_STYLES[activeModule.accent];

        const renderMiniPerimeterCard = (item: typeof packedItems[number], compactMobile = false) => {
            const mod = moduleMap.get(item.id);
            if (!mod) return null;
            const Icon = mod.icon;
            const tone = BENTO_ACCENT_STYLES[mod.accent];
            const label = mod.shortTitle || mod.title;

            return (
                <button
                    key={mod.id}
                    type="button"
                    onClick={(event) => openCenterStage(mod.id, event.currentTarget)}
                    data-bento-perimeter-card={mod.id}
                    title={mod.title}
                    className={`group relative text-start transition-all cursor-pointer select-none ${focusRingClass} ${
                        compactMobile
                            ? 'shrink-0 min-h-11 px-3 py-2 rounded-xl flex items-center gap-2'
                            : 'w-full p-2.5 rounded-2xl flex flex-col gap-1.5'
                    } ${
                        isBento
                            ? 'bg-white hover:bg-[#fef9c3] text-black border-2 border-black shadow-[3px_3px_0px_#000] hover:-translate-y-0.5 active:translate-y-0'
                            : 'bg-[#141210] hover:bg-[#1e1b18] text-[#f5f3ec] border border-[#2b2722] hover:border-[#bef264]/50 shadow-[0_3px_0_#050504]'
                    }`}
                >
                    <div className={`flex items-center justify-between gap-1.5 ${compactMobile ? '' : 'w-full'}`}>
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            isBento
                                ? `${tone.iconBg} text-black border-[1.5px] border-black shadow-[1px_1px_0px_#000]`
                                : `border ${tone.noirIcon}`
                        }`}>
                            <Icon className="w-3.5 h-3.5 stroke-[2.25]" />
                        </div>

                        {mod.badge !== undefined && mod.badge !== 0 && mod.badge !== '0' && (
                            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black leading-none shrink-0 ${
                                mod.badgeAlert
                                    ? isBento
                                        ? 'bg-[#f43f5e] text-white border border-black'
                                        : 'bg-[#fb7185] text-[#0a0908]'
                                    : isBento
                                        ? 'bg-[#bef264] text-black border border-black'
                                        : 'bg-[#1c1917] text-[#d6d0c7] border border-[#2f2a24]'
                            }`}>
                                {mod.badge}
                            </span>
                        )}
                    </div>

                    <div className="min-w-0">
                        <div className={`text-[10.5px] font-black uppercase tracking-tight leading-tight truncate ${
                            isBento ? `text-black ${bentoMono}` : 'text-[#f5f3ec]'
                        }`}>
                            {label}
                        </div>
                        {!compactMobile && mod.metrics?.[0] && (
                            <div className={`text-[9.5px] font-bold truncate mt-0.5 ${
                                isBento ? 'text-slate-600' : 'text-[#a8a29e]'
                            }`}>
                                {mod.metrics[0].label
                                    ? `${mod.metrics[0].value} ${mod.metrics[0].label}`
                                    : mod.metrics[0].value}
                            </div>
                        )}
                    </div>
                </button>
            );
        };

        return (
            <div ref={stageRef} className="bento-expanded-stage w-full flex-1 min-h-0 flex flex-col gap-0 sm:gap-3 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-[0.99] motion-safe:duration-200">
                <nav aria-label={tx('Workspace modules', 'وحدات مساحة العمل')} className={`pwa-workspace-nav ${scope === 'teacher' ? 'flex overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap' : 'xl:hidden flex overflow-x-auto no-scrollbar'} items-center gap-1.5 sm:gap-2 px-2.5 py-2 sm:p-2 rounded-none sm:rounded-2xl border-y sm:border-2 ${
                    isBento
                        ? 'bg-white/95 border-black sm:shadow-[3px_3px_0px_#000]'
                        : 'bg-[#141210]/95 border-[#2b2722]'
                }`}>
                    <button
                        type="button"
                        onClick={minimizeToMosaic}
                        className={`shrink-0 min-h-9 sm:min-h-11 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${focusRingClass} ${
                            isBento
                                ? 'bg-[#fde047] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                : 'bg-[#bef264] text-[#0a0908]'
                        }`}
                    >
                        <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{scope === 'teacher' ? tx('Dashboard', 'لوحة التحكم') : tx('Home', 'الرئيسية')}</span>
                    </button>
                    {otherPacked.map(item => renderMiniPerimeterCard(item, true))}
                </nav>

                <div className="flex-1 min-h-0 flex items-stretch gap-3.5">
                    {scope !== 'teacher' && <aside
                        aria-label={tx('Primary tabs', 'التبويبات الأساسية')}
                        className="hidden xl:flex w-[128px] 2xl:w-[142px] shrink-0 flex-col gap-2.5 overflow-y-auto no-scrollbar py-0.5"
                    >
                        <button
                            type="button"
                            onClick={minimizeToMosaic}
                            className={`w-full min-h-11 p-2.5 rounded-2xl text-start flex items-center gap-2 cursor-pointer transition-all ${focusRingClass} ${
                                isBento
                                    ? `bg-[#fde047] hover:bg-[#facc15] text-black border-2 border-black shadow-[3px_3px_0px_#000] font-black ${bentoMono}`
                                    : 'bg-[#bef264] hover:bg-[#d2fa8a] text-[#0a0908] font-black shadow-[0_3px_0_#050504]'
                            }`}
                        >
                            <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span className="text-[10px] uppercase tracking-wider leading-tight">{tx('Dashboard', 'لوحة التحكم')}</span>
                        </button>
                        {leftPerimeter.map(item => renderMiniPerimeterCard(item))}
                    </aside>}

                    <section
                        aria-label={activeModule.title}
                        data-bento-motion-panel
                        className={`pwa-workspace-panel flex-1 min-w-0 flex flex-col rounded-none sm:rounded-[1.75rem] overflow-hidden ${
                            isBento
                                ? 'bg-white text-black border-0 sm:border-[3px] border-black sm:shadow-[7px_7px_0px_#000]'
                                : `bg-[#141210] text-[#f5f3ec] border-0 sm:border-[1.5px] border-[#2b2722] border-t-[3px] ${activeTone.noirBorder} sm:shadow-[0_8px_0_#050504]`
                        }`}
                    >
                        <div className={`grid w-full shrink-0 items-center gap-2 sm:gap-3 px-3 py-2.5 sm:px-6 sm:py-3 ${
                            scope === 'teacher'
                                ? 'grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_minmax(0,auto)_auto]'
                                : 'grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'
                        } ${
                            isBento
                                ? `${activeTone.previewBanner} border-b-2 sm:border-b-[2.5px] border-black`
                                : 'bg-[#191613] border-b border-[#2b2722]'
                        }`}>
                            {scope !== 'teacher' && <div aria-hidden="true" className="hidden lg:block" />}

                            <div className={`flex min-w-0 items-center gap-2.5 sm:gap-3 ${scope === 'teacher' ? '' : 'justify-self-start lg:justify-self-center'}`}>
                                <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                    isBento
                                        ? 'bg-white text-black border-2 border-black shadow-[1.5px_1.5px_0px_#000]'
                                        : `border ${activeTone.noirIcon}`
                                }`}>
                                    <ActiveIcon className="w-4 h-4 sm:w-4.5 sm:h-4.5 stroke-[2.4]" aria-hidden="true" />
                                </div>
                                <div className="min-w-0">
                                    <h2 className={`text-sm sm:text-lg font-black tracking-tight ${scope === 'teacher' ? 'wrap-break-word' : 'truncate'} ${
                                        isBento ? `text-black ${bentoMono}` : 'text-[#f5f3ec]'
                                    }`}>
                                        {activeModule.title}
                                    </h2>
                                </div>
                            </div>

                            {scope === 'teacher' && workspaceToolbarSlot && (
                                <div className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:col-start-2 lg:row-start-1">
                                    {workspaceToolbarSlot}
                                </div>
                            )}

                            <div className={`flex min-w-0 items-center gap-1.5 sm:gap-2 ${
                                scope === 'teacher'
                                    ? 'col-start-2 row-start-1 justify-self-end lg:col-start-3'
                                    : 'justify-end justify-self-end'
                            }`}>
                                {scope !== 'teacher' && workspaceToolbarSlot}

                                <button
                                    type="button"
                                    onClick={minimizeToMosaic}
                                    title={tx('Close tab', 'إغلاق التبويب')}
                                    aria-label={tx('Close tab', 'إغلاق التبويب')}
                                    data-bento-motion-focus
                                    className={`min-h-9 px-2.5 sm:px-3.5 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${focusRingClass} ${
                                        isBento
                                            ? 'bg-black hover:bg-slate-800 text-[#bef264] border-2 border-black shadow-[2px_2px_0px_#000]'
                                            : 'bg-[#bef264] hover:bg-[#d2fa8a] text-[#0a0908] font-black'
                                    }`}
                                >
                                    <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span className="hidden sm:inline">{tx('Close', 'إغلاق')}</span>
                                </button>
                            </div>
                        </div>

                        <div className={`flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 sm:p-6 ${activeModule.workspaceClassName ?? ''}`}>
                            {activeModule.renderWorkspace()}
                        </div>
                    </section>

                    {scope !== 'teacher' && rightPerimeter.length > 0 && (
                        <aside
                            aria-label={tx('More tabs', 'تبويبات إضافية')}
                            className="hidden xl:flex w-[128px] 2xl:w-[142px] shrink-0 flex-col gap-2.5 overflow-y-auto no-scrollbar py-0.5"
                        >
                            {rightPerimeter.map(item => renderMiniPerimeterCard(item))}
                        </aside>
                    )}
                </div>
            </div>
        );
    }

    // =========================================================================
    // STAGE 1 (FLUSH-EDGE 24-COL MOSAIC) + STAGE 2 (INLINE QUICK PREVIEW)
    // =========================================================================
    return (
        <div ref={stageRef} className="w-full flex flex-col gap-4">
            {mosaicHeaderSlot}

            <div className="w-full flex items-stretch gap-4">
                {showInternalSlimRail && (
                    <aside
                        aria-label={tx('Quick navigation', 'تنقل سريع')}
                        className={`hidden lg:flex w-[72px] shrink-0 rounded-[1.75rem] p-2.5 flex-col items-center justify-between gap-3 ${
                            isBento
                                ? 'bg-white text-black border-[3px] border-black shadow-[5px_5px_0px_#000]'
                                : 'bg-[#141210] text-[#f5f3ec] border-[1.5px] border-[#2b2722] shadow-[0_5px_0_#050504]'
                        }`}
                    >
                        <div className="w-full flex flex-col items-center gap-2">
                            {slimRailHeaderSlot}
                            <div className={`w-8 border-t ${isBento ? 'border-black/20' : 'border-white/10'}`} />
                            {packedItems.slice(0, 7).map(item => {
                                const mod = moduleMap.get(item.id);
                                if (!mod) return null;
                                const Icon = mod.icon;
                                const tone = BENTO_ACCENT_STYLES[mod.accent];
                                const isPreviewing = previewModuleId === mod.id;
                                return (
                                    <button
                                        key={mod.id}
                                        type="button"
                                        onClick={() => openCenterStage(mod.id)}
                                        title={mod.title}
                                        aria-label={tx(`Open ${mod.title}`, `فتح ${mod.title}`)}
                                        className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${focusRingClass} ${
                                            isPreviewing
                                                ? isBento
                                                    ? `${tone.iconBg} text-black border-2 border-black shadow-[2px_2px_0px_#000]`
                                                    : 'bg-[#bef264] text-[#0a0908]'
                                                : isBento
                                                    ? 'bg-[#f8fafc] hover:bg-[#fef08a] text-black border-2 border-black/80 hover:border-black hover:shadow-[2px_2px_0px_#000]'
                                                    : 'bg-[#1c1917] hover:bg-[#26221e] text-[#d6d0c7] hover:text-[#bef264] border border-[#2f2a24]'
                                        }`}
                                    >
                                        <Icon className="w-4.5 h-4.5 stroke-[2.25]" aria-hidden="true" />
                                        {mod.badge !== undefined && mod.badge !== 0 && mod.badge !== '0' && (
                                            <span className={`absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black flex items-center justify-center ${
                                                mod.badgeAlert
                                                    ? 'bg-[#f43f5e] text-white border border-black'
                                                    : isBento
                                                        ? 'bg-[#bef264] text-black border border-black'
                                                        : 'bg-[#bef264] text-[#0a0908]'
                                            }`}>
                                                {mod.badge}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {slimRailFooterSlot && (
                            <div className="w-full flex flex-col items-center gap-2 pt-2 border-t border-black/15 dark:border-white/10">
                                {slimRailFooterSlot}
                            </div>
                        )}
                    </aside>
                )}

                {/* Outer Fixed-Edge Container (flat edge-to-edge on mobile, framed card on sm+) */}
                <div className={`pwa-workspace-outer flex-1 min-w-0 rounded-none sm:rounded-[2rem] px-3 py-2 sm:p-5 space-y-3 sm:space-y-3.5 ${
                    isBento
                        ? 'bg-transparent sm:bg-white/90 border-0 sm:border-[3px] border-black sm:shadow-[7px_7px_0px_#000]'
                        : 'bg-transparent sm:bg-[#11100e]/90 border-0 sm:border-[1.5px] border-[#2b2722] sm:shadow-[0_6px_0_#050504]'
                }`}>
                    {/* Minimal Clean Control Bar */}
                    <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
                        <div
                            role="group"
                            aria-label={tx('Layout mode', 'وضع الترتيب')}
                            className={`inline-flex min-h-11 sm:min-h-9 p-0.5 rounded-xl items-center gap-0.5 ${
                                isBento
                                    ? 'bg-[#f1f5f9] border-2 border-black shadow-[2px_2px_0px_#000]'
                                    : 'bg-[#191613] border border-[#2f2a24]'
                            }`}
                        >
                            <button
                                type="button"
                                onClick={() => handleSetMode('smart')}
                                aria-pressed={prefs.mode === 'smart'}
                                title={tx('Automatic smart layout', 'ترتيب تلقائي ذكي')}
                                className={`min-h-10 sm:min-h-8 px-3 rounded-[10px] text-[11px] font-black uppercase tracking-wider cursor-pointer transition-all ${focusRingClass} ${
                                    prefs.mode === 'smart'
                                        ? isBento
                                            ? 'bg-[#bef264] text-black border border-black'
                                            : 'bg-[#bef264] text-[#0a0908] shadow-sm'
                                        : isBento
                                            ? 'text-slate-700 hover:text-black'
                                            : 'text-[#a8a29e] hover:text-[#f5f3ec]'
                                }`}
                            >
                                {tx('Auto', 'تلقائي')}
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSetMode('manual')}
                                aria-pressed={prefs.mode === 'manual'}
                                title={tx('Custom manual layout', 'ترتيب مخصص يدوي')}
                                className={`min-h-10 sm:min-h-8 px-3 rounded-[10px] text-[11px] font-black uppercase tracking-wider cursor-pointer transition-all ${focusRingClass} ${
                                    prefs.mode === 'manual'
                                        ? isBento
                                            ? 'bg-[#93c5fd] text-black border border-black'
                                            : 'bg-[#bae6fd] text-[#0a0908] shadow-sm'
                                        : isBento
                                            ? 'text-slate-700 hover:text-black'
                                            : 'text-[#a8a29e] hover:text-[#f5f3ec]'
                                }`}
                            >
                                {tx('Custom', 'مخصص')}
                            </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                            {isArranging && (Object.keys(prefs.sizes).length > 0 || Object.keys(prefs.clicks).length > 0 || prefs.mode === 'manual') && (
                                <button
                                    type="button"
                                    onClick={handleResetLayout}
                                    title={tx('Reset layout', 'إعادة ضبط الترتيب')}
                                    aria-label={tx('Reset layout', 'إعادة ضبط الترتيب')}
                                    className={`min-h-11 sm:min-h-9 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-all ${focusRingClass} ${
                                        isBento
                                            ? 'bg-white hover:bg-[#fecdd3] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                            : 'bg-[#231417] hover:bg-[#32191e] text-[#fda4af] border border-[#fda4af]/35'
                                    }`}
                                >
                                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>{tx('Reset', 'إعادة ضبط')}</span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => {
                                    if (!isArranging && previewModuleId) {
                                        setPreview({ open: null, closing: previewModuleId });
                                    }
                                    setIsArranging(!isArranging);
                                }}
                                aria-pressed={isArranging}
                                title={isArranging ? tx('Finish arranging cards', 'إنهاء ترتيب البطاقات') : tx('Arrange dashboard cards', 'ترتيب بطاقات لوحة التحكم')}
                                aria-label={isArranging ? tx('Done arranging', 'تم الترتيب') : tx('Arrange cards', 'ترتيب البطاقات')}
                                className={`min-h-11 sm:min-h-9 px-3.5 rounded-xl text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-all ${focusRingClass} ${
                                    isArranging
                                        ? isBento
                                            ? 'bg-[#fde047] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                            : 'bg-[#fde047] text-[#0a0908]'
                                        : isBento
                                            ? 'bg-white hover:bg-[#f8fafc] text-black border-2 border-black shadow-[2px_2px_0px_#000]'
                                            : 'bg-[#1c1917] hover:bg-[#26221e] text-[#f5f3ec] border border-[#2f2a24]'
                                }`}
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isArranging ? tx('Done', 'تم') : tx('Arrange', 'ترتيب')}</span>
                            </button>
                        </div>
                    </div>

                    {/* STAGE 1: FLUSH-EDGE 24-COLUMN ASYMMETRIC BENTO MOSAIC */}
                    <div className={`grid grid-cols-1 sm:[grid-template-columns:repeat(12,minmax(0,1fr))] lg:[grid-template-columns:repeat(24,minmax(0,1fr))] gap-3 ${previewModuleId ? 'items-start' : 'items-stretch'} [grid-auto-flow:row_dense]`}>
                        {packedItems.map((item, idx) => {
                            const mod = moduleMap.get(item.id);
                            if (!mod) return null;
                            const Icon = mod.icon;
                            const tone = BENTO_ACCENT_STYLES[mod.accent];
                            const isSmall = item.tier === 'sm' || item.colSpan24 <= 6;
                            const isMedium = !isSmall && (item.tier === 'md' || item.colSpan24 <= 10);
                            const isXL = item.tier === 'xl' && item.colSpan24 >= 13;
                            const isLargeOrXL = !isSmall && !isMedium;
                            const isSelectedPreview = previewModuleId === mod.id;
                            const previewId = `${previewIdPrefix}-${mod.id}`;
                            const isBeingDragged = draggedId === mod.id;
                            const isDropTarget = dragOverId === mod.id && draggedId !== mod.id;

                            const smSpanClass = SM_SPAN_12_CLASSES[item.colSpan12Tablet] || 'sm:[grid-column:span_6_/_span_6]';
                            const lgSpanClass = LG_SPAN_24_CLASSES[item.colSpan24] || 'lg:[grid-column:span_8_/_span_8]';

                            return (
                                <div
                                    key={mod.id}
                                    data-bento-motion-tile={mod.id}
                                    draggable={isArranging}
                                    onDragStart={() => setDraggedId(mod.id)}
                                    onDragOver={(e) => {
                                        if (!isArranging) return;
                                        e.preventDefault();
                                        if (dragOverId !== mod.id) setDragOverId(mod.id);
                                    }}
                                    onDragLeave={() => {
                                        if (dragOverId === mod.id) setDragOverId(null);
                                    }}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        if (draggedId) {
                                            handleDropReorder(draggedId, mod.id);
                                        }
                                        setDraggedId(null);
                                        setDragOverId(null);
                                    }}
                                    onDragEnd={() => {
                                        setDraggedId(null);
                                        setDragOverId(null);
                                    }}
                                    onClick={() => {
                                        if (isArranging) return;
                                        openPreviewStage(mod.id);
                                    }}
                                    onDoubleClick={() => {
                                        if (isArranging) return;
                                        openCenterStage(mod.id);
                                    }}
                                    className={`col-span-1 ${smSpanClass} ${lgSpanClass} group relative flex min-w-0 flex-col justify-between transition-all select-none ${
                                        isSmall
                                            ? 'rounded-2xl p-3.5 sm:p-3 min-h-[112px] sm:min-h-[104px] gap-2.5 sm:gap-2'
                                            : isMedium
                                                ? 'rounded-[1.3rem] sm:rounded-[1.4rem] p-3.5 sm:p-4 min-h-[124px] sm:min-h-[148px] gap-2.5'
                                                : isXL
                                                    ? 'rounded-[1.4rem] sm:rounded-[1.75rem] p-4 sm:p-6 min-h-[144px] sm:min-h-[214px] gap-3 sm:gap-3.5'
                                                    : 'rounded-[1.35rem] sm:rounded-[1.6rem] p-4 sm:p-5 min-h-[136px] sm:min-h-[182px] gap-3'
                                    } ${isArranging ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${
                                        isBeingDragged ? 'opacity-50 scale-[0.98]' : ''
                                    } ${
                                        isDropTarget
                                            ? isBento
                                                ? 'ring-4 ring-[#bef264] -translate-y-1'
                                                : 'ring-2 ring-[#bef264] -translate-y-1'
                                            : ''
                                    } ${
                                        isBento
                                            ? `${isLargeOrXL ? tone.cardTint : 'bg-white'} hover:bg-[#fefce8] text-black border-[2.5px] border-black ${
                                                isSelectedPreview
                                                    ? 'shadow-[6px_6px_0px_#000] ring-2 ring-black'
                                                    : isSmall
                                                        ? 'shadow-[3px_3px_0px_#000] hover:shadow-[5px_5px_0px_#000] hover:-translate-y-0.5'
                                                        : 'shadow-[4px_4px_0px_#000] hover:shadow-[6px_6px_0px_#000] hover:-translate-y-0.5'
                                            }`
                                            : `bg-[#151311] hover:bg-[#1c1917] text-[#f5f3ec] border-[1.5px] ${
                                                isSelectedPreview ? 'border-[#bef264]' : 'border-[#2b2722]'
                                            } border-t-[3px] ${tone.noirBorder} shadow-[0_4px_0_#050504]`
                                    }`}
                                >
                                    {/* Top Row: Icon + Title + Badge */}
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className={`${
                                                isSmall
                                                    ? 'w-8 h-8 rounded-xl'
                                                    : isXL
                                                        ? 'w-12 h-12 rounded-2xl'
                                                        : isLargeOrXL
                                                            ? 'w-10 h-10 rounded-2xl'
                                                            : 'w-9 h-9 rounded-xl'
                                            } flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
                                                isBento
                                                    ? `${tone.iconBg} text-black border-2 border-black shadow-[1.5px_1.5px_0px_#000]`
                                                    : `border ${tone.noirIcon}`
                                            }`}>
                                                <Icon className={`${
                                                    isSmall ? 'w-3.5 h-3.5' : isXL ? 'w-6 h-6' : 'w-4.5 h-4.5'
                                                } stroke-[2.3]`} aria-hidden="true" />
                                            </div>

                                            <div className="min-w-0">
                                                {!isSmall && mod.category && (
                                                    <div className={`text-[9.5px] font-black uppercase tracking-widest truncate ${
                                                        isBento ? `text-slate-600 ${bentoMono}` : 'text-[#a8a29e]'
                                                    }`}>
                                                        {mod.category}
                                                    </div>
                                                )}
                                                <h3 className={`${
                                                    isSmall
                                                        ? 'text-sm sm:text-[13px]'
                                                        : isXL
                                                            ? 'text-lg sm:text-2xl'
                                                            : isLargeOrXL
                                                                ? 'text-base sm:text-lg'
                                                                : 'text-sm sm:text-base'
                                                } font-black tracking-tight truncate ${
                                                    isBento ? `text-black ${bentoMono}` : 'text-[#f5f3ec]'
                                                }`}>
                                                    {isSmall ? (mod.shortTitle || mod.title) : mod.title}
                                                </h3>
                                            </div>
                                        </div>

                                        {mod.badge !== undefined && mod.badge !== 0 && mod.badge !== '0' && (
                                            <span className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-black shrink-0 ${
                                                mod.badgeAlert
                                                    ? isBento
                                                        ? 'bg-[#f43f5e] text-white border border-black'
                                                        : 'bg-[#fb7185] text-[#0a0908]'
                                                    : isBento
                                                        ? 'bg-[#bef264] text-black border border-black'
                                                        : 'bg-[#1e1b18] text-[#bef264] border border-[#bef264]/35'
                                            }`}>
                                                {mod.badge}
                                            </span>
                                        )}
                                    </div>

                                    {/* Middle Content — Scaled to Card Tier so Small Cards Stay Truly Compact */}
                                    {!isSmall && (
                                        <div className="space-y-2">
                                            <p className={`text-xs leading-relaxed ${isLargeOrXL ? 'line-clamp-2' : 'line-clamp-1'} ${
                                                isBento ? 'text-slate-700 font-medium' : 'text-[#b5aea4]'
                                            }`}>
                                                {mod.subtitle}
                                            </p>

                                            {mod.metrics && mod.metrics.length > 0 && (
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {mod.metrics.slice(0, isXL || (isLargeOrXL && item.colSpan24 >= 11) ? 3 : isLargeOrXL ? 2 : 1).map((m, mIdx) => (
                                                        <div
                                                            key={mIdx}
                                                            className={`px-2.5 py-0.5 rounded-lg text-[10.5px] font-bold flex items-center gap-1.5 ${
                                                                isBento
                                                                    ? 'bg-white text-black border-[1.5px] border-black shadow-[1px_1px_0px_#000]'
                                                                    : 'bg-[#1c1917] text-[#e7e5e4] border border-[#2f2a24]'
                                                            }`}
                                                        >
                                                            <span className="font-black">{m.value}</span>
                                                            {m.label ? (
                                                                <span className={isBento ? 'text-slate-600' : 'text-[#a8a29e]'}>{m.label}</span>
                                                            ) : null}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Bottom Controls */}
                                    <div className="min-w-0">
                                        {isArranging ? (
                                            <div
                                                onClick={(e) => e.stopPropagation()}
                                                className={`pt-2 border-t flex items-center justify-between gap-2 flex-wrap ${
                                                    isBento ? 'border-black/15' : 'border-white/10'
                                                }`}
                                            >
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        disabled={idx === 0}
                                                        onClick={() => handleMoveCard(mod.id, -1)}
                                                        title={isArabic ? 'نقل البطاقة للأمام (يمين)' : 'Move left'}
                                                        aria-label={isArabic ? `نقل ${mod.title} للأمام` : `Move ${mod.title} left`}
                                                        className={`min-h-11 min-w-11 sm:min-h-7 sm:min-w-7 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-35 ${focusRingClass} ${
                                                            isBento
                                                                ? 'bg-white hover:bg-[#fde047] text-black border border-black'
                                                                : 'bg-[#24201c] hover:bg-[#322c26] text-[#f5f3ec]'
                                                        }`}
                                                    >
                                                        <ArrowLeft className="w-3.5 h-3.5 rtl-flip" aria-hidden="true" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={idx === packedItems.length - 1}
                                                        onClick={() => handleMoveCard(mod.id, 1)}
                                                        title={isArabic ? 'نقل البطاقة للخلف (يسار)' : 'Move right'}
                                                        aria-label={isArabic ? `نقل ${mod.title} للخلف` : `Move ${mod.title} right`}
                                                        className={`min-h-11 min-w-11 sm:min-h-7 sm:min-w-7 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-35 ${focusRingClass} ${
                                                            isBento
                                                                ? 'bg-white hover:bg-[#fde047] text-black border border-black'
                                                                : 'bg-[#24201c] hover:bg-[#322c26] text-[#f5f3ec]'
                                                        }`}
                                                    >
                                                        <ArrowRight className="w-3.5 h-3.5 rtl-flip" aria-hidden="true" />
                                                    </button>
                                                </div>

                                                <div className="flex items-center gap-1" role="group" aria-label={tx('Card size', 'حجم البطاقة')}>
                                                    {(['sm', 'md', 'lg', 'xl'] as BentoCardSizeTier[]).map(tierOpt => {
                                                        const isCurrent = item.tier === tierOpt;
                                                        const tierTitle = getTierAriaLabel(tierOpt);
                                                        return (
                                                            <button
                                                                key={tierOpt}
                                                                type="button"
                                                                onClick={() => handleSetSizeTier(mod.id, tierOpt)}
                                                                title={tierTitle}
                                                                aria-label={`${mod.title}: ${tierTitle}`}
                                                                aria-pressed={isCurrent}
                                                                className={`min-h-11 min-w-9 sm:min-h-7 sm:min-w-7 px-2 sm:px-1.5 rounded-lg text-[10px] font-black cursor-pointer transition-all ${focusRingClass} ${
                                                                    isCurrent
                                                                        ? isBento
                                                                            ? 'bg-[#bef264] text-black border-[1.5px] border-black'
                                                                            : 'bg-[#bef264] text-[#0a0908]'
                                                                        : isBento
                                                                            ? 'bg-white hover:bg-slate-100 text-slate-700 border border-black/35'
                                                                            : 'bg-[#1c1917] text-[#a8a29e] hover:text-white border border-[#2f2a24]'
                                                                }`}
                                                            >
                                                                {TIER_LABELS[tierOpt]}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                                <div className="min-w-0">
                                                    {isSmall ? (
                                                        mod.metrics?.[0] ? (
                                                            <span className={`text-[11px] font-bold truncate block ${
                                                                isBento ? 'text-slate-600' : 'text-[#a8a29e]'
                                                            }`}>
                                                                {mod.metrics[0].label
                                                                    ? `${mod.metrics[0].value} ${mod.metrics[0].label}`
                                                                    : mod.metrics[0].value}
                                                            </span>
                                                        ) : null
                                                    ) : isLargeOrXL && mod.inlineAction ? (
                                                        <button
                                                            type="button"
                                                            disabled={mod.inlineAction.disabled}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (mod.inlineAction?.disabled) return;
                                                                if (mod.inlineAction?.onClick) {
                                                                    recordCardUsage(mod.id, 1);
                                                                    mod.inlineAction.onClick();
                                                                } else {
                                                                    changeWorkspace(mod.id, 1);
                                                                }
                                                            }}
                                                            className={`min-h-11 px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider truncate inline-flex items-center justify-center cursor-pointer transition-all disabled:opacity-45 disabled:cursor-not-allowed ${focusRingClass} ${
                                                                isBento
                                                                    ? 'bg-[#bef264] hover:bg-[#a3e635] text-black border-[1.5px] border-black shadow-[1.5px_1.5px_0px_#000]'
                                                                    : 'bg-[#bef264] hover:bg-[#d2fa8a] text-[#0a0908]'
                                                            }`}
                                                        >
                                                            {mod.inlineAction.label}
                                                        </button>
                                                    ) : null}
                                                </div>

                                                <div className="flex items-center gap-1.5 shrink-0 ms-auto">
                                                    <button
                                                        id={`${previewId}-toggle`}
                                                        type="button"
                                                        onClick={(event) => {
                                                            event.stopPropagation();
                                                            openPreviewStage(mod.id);
                                                        }}
                                                        onDoubleClick={(event) => event.stopPropagation()}
                                                        aria-expanded={isSelectedPreview}
                                                        aria-controls={previewId}
                                                        aria-label={isSelectedPreview
                                                            ? tx(`Hide preview: ${mod.title}`, `إخفاء المعاينة: ${mod.title}`)
                                                            : tx(`Quick preview: ${mod.title}`, `معاينة سريعة: ${mod.title}`)}
                                                        title={isSelectedPreview ? tx('Hide preview', 'إخفاء المعاينة') : tx('Quick preview', 'معاينة سريعة')}
                                                        className={`min-h-11 min-w-11 px-3 py-2 inline-flex items-center justify-center gap-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider cursor-pointer transition-all ${focusRingClass} ${
                                                            isBento
                                                                ? isSelectedPreview
                                                                    ? 'border-[1.5px] border-black bg-[#fde047] text-black shadow-[1.5px_1.5px_0px_#000]'
                                                                    : 'border-[1.5px] border-black bg-white hover:bg-[#fef08a] text-black'
                                                                : isSelectedPreview
                                                                    ? 'border border-[#bef264] bg-[#26221e] text-[#bef264]'
                                                                    : 'border border-[#2f2a24] bg-[#1e1b18] text-[#d6d0c7] hover:text-white'
                                                        }`}
                                                    >
                                                        <ChevronDown aria-hidden="true" className={`size-3.5 shrink-0 motion-safe:transition-transform ${isSelectedPreview ? 'rotate-180' : ''}`} />
                                                        <span>{isSelectedPreview ? tx('Hide', 'إخفاء') : tx('Preview', 'معاينة')}</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            openCenterStage(mod.id);
                                                        }}
                                                        title={tx(`Open ${mod.title}`, `فتح ${mod.title}`)}
                                                        aria-label={tx(`Open ${mod.title}`, `فتح ${mod.title}`)}
                                                        data-bento-motion-focus
                                                        className={`min-h-11 min-w-11 px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${focusRingClass} ${
                                                            isBento
                                                                ? 'bg-[#fde047] hover:bg-[#facc15] text-black border-[1.5px] border-black shadow-[1.5px_1.5px_0px_#000]'
                                                                : 'bg-[#bef264] hover:bg-[#d2fa8a] text-[#0a0908] border border-[#bef264]'
                                                        }`}
                                                    >
                                                        <Maximize2 className="w-3.5 h-3.5 stroke-[2.5] shrink-0" aria-hidden="true" />
                                                        <span>{tx('Open', 'فتح')}</span>
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                        <div
                                            id={previewId}
                                            className="bento-inline-preview"
                                            data-open={isSelectedPreview ? 'true' : undefined}
                                            inert={!isSelectedPreview}
                                            onClick={(event) => event.stopPropagation()}
                                            onDoubleClick={(event) => event.stopPropagation()}
                                        >
                                            <div className="min-h-0 min-w-0 overflow-hidden">
                                                {(isSelectedPreview || closingPreviewId === mod.id) && (
                                                    <div className={`mt-3 min-w-0 border-t pt-3 px-0.5 pb-0.5 cursor-auto select-text ${isBento ? 'border-black/20' : 'border-white/15'}`}>
                                                        <BentoPreviewContent
                                                            renderPreview={mod.renderPreview}
                                                            openCenterTab={() => openCenterStage(mod.id)}
                                                            closePreview={closePreview}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdaptiveBentoWorkspace;
