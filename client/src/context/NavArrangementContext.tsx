/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import {
    Home,
    Trophy,
    Award,
    Gamepad2,
    Calendar,
    ShoppingBag,
    Settings,
    BarChart3
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';

export interface NavItemDef {
    path: string;
    label: string;
    shortLabel: string;
    arLabel?: string;
    arShortLabel?: string;
    icon: React.ComponentType<{ className?: string }>;
    description: string;
    arDescription?: string;
    category?: 'core' | 'learning' | 'multiplayer' | 'social' | 'system';
}

export const NAV_AR_TRANSLATIONS: Record<string, { label: string; shortLabel: string; description: string }> = {
    '/': {
        label: 'الرئيسية',
        shortLabel: 'الرئيسية',
        description: 'لوحة التحكم، نظرة عامة وبداية سريعة'
    },
    '/tracks': {
        label: 'مسارات التعلم',
        shortLabel: 'المسارات',
        description: 'خريطة المسارات التعليمية خطوة بخطوة'
    },
    '/tournaments': {
        label: 'البطولات والساحات',
        shortLabel: 'البطولات',
        description: 'مسابقات وجداول بطولات وتحديات مباشرة'
    },
    '/leaderboard': {
        label: 'المتصدرين',
        shortLabel: 'المتصدرين',
        description: 'الترتيب العالمي وأعلى النقاط'
    },
    '/classroom': {
        label: 'الساحة المباشرة',
        shortLabel: 'الساحة',
        description: 'منافسات مباشرة، تحدي الأدوار وتحدي الكل يجاوب'
    },
    '/live-arena': {
        label: 'الساحة المباشرة',
        shortLabel: 'الساحة',
        description: 'منافسات مباشرة، تحدي الأدوار وتحدي الكل يجاوب'
    },
    '/daily': {
        label: 'تحدي النهارده',
        shortLabel: 'يومي',
        description: 'أسئلة يومية ومكافآت الستريك'
    },
    '/clans': {
        label: 'كلاساتي',
        shortLabel: 'الكلاسات',
        description: 'الكلاسات، السيشنات، الشرايح والواجبات'
    },
    '/classes': {
        label: 'كلاساتي',
        shortLabel: 'الكلاسات',
        description: 'الكلاسات والسيشنات والسبورة التفاعلية'
    },
    '/quizzes': {
        label: 'بنك الكويزات',
        shortLabel: 'الكويزات',
        description: 'تصفح وتجربة الكويزات قبل إرسالها للكلاس'
    },
    '/shop': {
        label: 'متجر الجوائز',
        shortLabel: 'المتجر',
        description: 'أفاتار، ألقاب، شارات ومساعدات'
    },
    '/social': {
        label: 'الأصدقاء والمواجهات',
        shortLabel: 'السوشيال',
        description: 'أصحابك وتحديات 1 ضد 1 المباشرة'
    },
    '/analytics': {
        label: 'التحليلات والإحصائيات',
        shortLabel: 'الإحصائيات',
        description: 'رادار مستواك وتطور الدرجات والدقة'
    },
    '/admin': {
        label: 'لوحة الإدارة',
        shortLabel: 'الإدارة',
        description: 'إدارة النظام والكويزات والأسئلة والأعضاء'
    }
};

export const NAV_PRESET_AR: Record<PresetKey, { title: string; description: string }> = {
    default: {
        title: 'المتوازن (الافتراضي)',
        description: 'توازن مثالي بين المسارات والبطولات والترتيب والتحديات'
    },
    competitor: {
        title: '⚔️ البطولات والتحديات',
        description: 'مخصص للتركيز على البطولات والمواجهات والمنافسة'
    },
    scholar: {
        title: '📚 المذاكرة والدراسة',
        description: 'يركز على المسارات والساحة المباشرة والتحليلات والترتيب'
    },
    completionist: {
        title: '⭐ التحديات اليومية والجوائز',
        description: 'مظبوط لمتابعة الستريك اليومي والمتجر والمكافآت'
    }
};

export const ALL_NAV_REGISTRY: Record<string, NavItemDef> = {
    '/': {
        path: '/',
        label: 'Home',
        shortLabel: 'Home',
        icon: Home,
        description: 'Active track quizzes, daily overview & quick start',
        category: 'core'
    },
    '/tournaments': {
        path: '/tournaments',
        label: 'Arenas & Cups',
        shortLabel: 'Arenas',
        icon: Trophy,
        description: 'Scheduled tournament brackets & live events',
        category: 'multiplayer'
    },
    '/leaderboard': {
        path: '/leaderboard',
        label: 'Rankings',
        shortLabel: 'Rankings',
        icon: Award,
        description: 'Global leaderboard & division standings',
        category: 'core'
    },
    '/live-arena': {
        path: '/live-arena',
        label: 'Live Arena',
        shortLabel: 'Live Arena',
        icon: Gamepad2,
        description: 'Real-time turn-based duels & everyone-answers battles',
        category: 'multiplayer'
    },
    '/daily': {
        path: '/daily',
        label: 'Daily Challenge',
        shortLabel: 'Daily',
        icon: Calendar,
        description: 'Daily coding quests & streak bonuses',
        category: 'core'
    },
    '/shop': {
        path: '/shop',
        label: 'Reward Shop',
        shortLabel: 'Shop',
        icon: ShoppingBag,
        description: 'Avatars, titles, badges & power-ups',
        category: 'core'
    },
    '/analytics': {
        path: '/analytics',
        label: 'Analytics & Stats',
        shortLabel: 'Analytics',
        icon: BarChart3,
        description: 'Performance radar, score trends & accuracy',
        category: 'learning'
    },
    '/admin': {
        path: '/admin',
        label: 'Admin Console',
        shortLabel: 'Admin',
        icon: Settings,
        description: 'System management, outreach reminders, quizzes & users',
        category: 'system'
    }
};

export const DEFAULT_PRIMARY_PATHS = ['/', '/tournaments', '/leaderboard', '/daily', '/live-arena'];
export const DEFAULT_SECONDARY_PATHS = ['/shop', '/analytics'];

export const TEACHER_PRIMARY_PATHS = ['/', '/tournaments', '/leaderboard', '/live-arena', '/analytics'];
export const TEACHER_SECONDARY_PATHS = ['/shop', '/daily'];

const TEACHER_HIDDEN_PATHS = new Set<string>();

export interface NavArrangementConfig {
    primaryPaths: string[];
    secondaryPaths: string[];
    hiddenPaths: string[];
    syncWithBottomNav: boolean;
}

export type PresetKey = 'default' | 'competitor' | 'scholar' | 'completionist';

export const NAV_PRESETS: Record<PresetKey, { title: string; description: string; primary: string[]; secondary: string[] }> = {
    default: {
        title: 'Platform Balanced (Default)',
        description: 'Standard balance between active track quizzes, arenas, leaderboards, and daily challenges',
        primary: ['/', '/tournaments', '/leaderboard', '/daily', '/live-arena'],
        secondary: ['/shop', '/analytics']
    },
    competitor: {
        title: '⚔️ Competitive Arena',
        description: 'Optimized for players focused on tournaments, live duels, and leaderboard climbing',
        primary: ['/', '/tournaments', '/live-arena', '/leaderboard', '/daily'],
        secondary: ['/shop', '/analytics']
    },
    scholar: {
        title: '📚 Focused Study',
        description: 'Focused on your active track quizzes, performance analytics, daily practice, and rankings',
        primary: ['/', '/analytics', '/daily', '/leaderboard', '/tournaments'],
        secondary: ['/live-arena', '/shop']
    },
    completionist: {
        title: '⭐ Daily & Rewards',
        description: 'Tailored for streak hunters, shop collectors, and daily quest grinders',
        primary: ['/', '/daily', '/shop', '/leaderboard', '/tournaments'],
        secondary: ['/live-arena', '/analytics']
    }
};

interface NavArrangementContextType {
    config: NavArrangementConfig;
    isCustomizerOpen: boolean;
    openCustomizer: () => void;
    closeCustomizer: () => void;
    primaryItems: NavItemDef[];
    secondaryItems: NavItemDef[];
    hiddenItems: NavItemDef[];
    bottomNavItems: NavItemDef[];
    allAvailableItems: NavItemDef[];
    movePrimaryItem: (index: number, direction: 'left' | 'right') => void;
    moveSecondaryItem: (index: number, direction: 'up' | 'down') => void;
    pinToPrimary: (path: string, targetIndex?: number) => void;
    unpinToSecondary: (path: string, targetIndex?: number) => void;
    toggleHideItem: (path: string) => void;
    setSyncWithBottomNav: (sync: boolean) => void;
    applyPreset: (presetKey: PresetKey) => void;
    resetToDefault: () => void;
}

const NavArrangementContext = createContext<NavArrangementContextType | undefined>(undefined);

export const useNavArrangement = () => {
    const context = useContext(NavArrangementContext);
    if (!context) {
        throw new Error('useNavArrangement must be used within a NavArrangementProvider');
    }
    return context;
};

export const NavArrangementProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { currentUser } = useAuth();
    const { isArabic } = useLanguage();
    const isAdmin = currentUser?.role === 'admin';
    const isTeacher = false;
    const roleSuffix = isAdmin ? 'admin' : 'user';
    const storageKey = currentUser?.userId ? `quiz_nav_config_v2_${currentUser.userId}_${roleSuffix}` : 'quiz_nav_config_v2_guest';

    const getDefaultConfig = useCallback((): NavArrangementConfig => ({
        primaryPaths: isTeacher ? [...TEACHER_PRIMARY_PATHS] : [...DEFAULT_PRIMARY_PATHS],
        secondaryPaths: isTeacher ? [...TEACHER_SECONDARY_PATHS] : [...DEFAULT_SECONDARY_PATHS],
        hiddenPaths: [],
        syncWithBottomNav: true
    }), [isTeacher]);

    const readConfigForKey = useCallback((key: string): NavArrangementConfig => {
        try {
            const raw = localStorage.getItem(key);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed.primaryPaths) && Array.isArray(parsed.secondaryPaths)) {
                    return {
                        primaryPaths: parsed.primaryPaths.filter((p: string) => Boolean(ALL_NAV_REGISTRY[p])),
                        secondaryPaths: parsed.secondaryPaths.filter((p: string) => Boolean(ALL_NAV_REGISTRY[p])),
                        hiddenPaths: Array.isArray(parsed.hiddenPaths) ? parsed.hiddenPaths.filter((p: string) => Boolean(ALL_NAV_REGISTRY[p])) : [],
                        syncWithBottomNav: parsed.syncWithBottomNav ?? true
                    };
                }
            }
        } catch {
            // Ignore parse errors
        }
        return getDefaultConfig();
    }, [getDefaultConfig]);

    const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);

    // Initial load from localStorage
    const [config, setConfig] = useState<NavArrangementConfig>(() => readConfigForKey(storageKey));

    // Reload role-specific defaults/saved config when user or role changes
    useEffect(() => {
        setConfig(readConfigForKey(storageKey));
    }, [storageKey, readConfigForKey]);

    // Save to localStorage whenever config or storageKey changes
    useEffect(() => {
        try {
            localStorage.setItem(storageKey, JSON.stringify(config));
        } catch {
            // Ignore quota issues
        }
    }, [config, storageKey]);

    const resolveNavItem = useCallback((path: string): NavItemDef | undefined => {
        const base = ALL_NAV_REGISTRY[path];
        if (!base) return undefined;
        if (isArabic) {
            const ar = NAV_AR_TRANSLATIONS[path];
            if (ar) {
                return {
                    ...base,
                    label: ar.label,
                    shortLabel: ar.shortLabel,
                    description: ar.description
                };
            }
        }
        return base;
    }, [isTeacher, isArabic]);

    // Available items filtered by role
    const allAvailableItems = useMemo(() => {
        const paths = Object.keys(ALL_NAV_REGISTRY);
        return paths
            .filter(path => path !== '/admin' || isAdmin)
            .filter(path => !isTeacher ? (path !== '/classes' && path !== '/quizzes') : !TEACHER_HIDDEN_PATHS.has(path))
            .map(resolveNavItem)
            .filter((item): item is NavItemDef => Boolean(item));
    }, [isAdmin, isTeacher, resolveNavItem]);

    // Resolve primary items
    const primaryItems = useMemo(() => {
        return config.primaryPaths
            .filter(path => !config.hiddenPaths.includes(path))
            .filter(path => path !== '/admin' || isAdmin)
            .filter(path => !isTeacher || !TEACHER_HIDDEN_PATHS.has(path))
            .map(resolveNavItem)
            .filter((item): item is NavItemDef => Boolean(item));
    }, [config.primaryPaths, config.hiddenPaths, isAdmin, isTeacher, resolveNavItem]);

    // Resolve secondary items ("More" dropdown)
    const secondaryItems = useMemo(() => {
        const explicitSecondary = config.secondaryPaths
            .filter(path => !config.primaryPaths.includes(path))
            .filter(path => !config.hiddenPaths.includes(path))
            .filter(path => path !== '/admin' || isAdmin)
            .filter(path => !isTeacher || !TEACHER_HIDDEN_PATHS.has(path))
            .map(resolveNavItem)
            .filter((item): item is NavItemDef => Boolean(item));

        // Always ensure admin console appears if admin and not already placed
        if (isAdmin && !config.primaryPaths.includes('/admin') && !config.secondaryPaths.includes('/admin') && !config.hiddenPaths.includes('/admin')) {
            const adminItem = resolveNavItem('/admin');
            if (adminItem) explicitSecondary.push(adminItem);
        }

        return explicitSecondary;
    }, [config.secondaryPaths, config.primaryPaths, config.hiddenPaths, isAdmin, isTeacher, resolveNavItem]);

    // Resolve hidden items
    const hiddenItems = useMemo(() => {
        return config.hiddenPaths
            .filter(path => path !== '/admin' || isAdmin)
            .filter(path => !isTeacher || !TEACHER_HIDDEN_PATHS.has(path))
            .map(resolveNavItem)
            .filter((item): item is NavItemDef => Boolean(item));
    }, [config.hiddenPaths, isAdmin, isTeacher, resolveNavItem]);

    // Resolve Mobile Bottom Nav Items
    const bottomNavItems = useMemo(() => {
        if (!config.syncWithBottomNav) {
            // Default 4 core paths + profile
            return ['/', '/tracks', '/tournaments', '/leaderboard']
                .map(resolveNavItem)
                .filter((i): i is NavItemDef => Boolean(i));
        }

        // Take the user's customized primary items (up to 4 items)
        const userSelection = primaryItems.slice(0, 4);
        if (userSelection.length < 4) {
            // Backfill from secondary if primary has fewer than 4 items
            const needed = 4 - userSelection.length;
            const fillers = secondaryItems.slice(0, needed);
            return [...userSelection, ...fillers];
        }
        return userSelection;
    }, [config.syncWithBottomNav, primaryItems, secondaryItems, resolveNavItem]);

    // Reorder Primary Items (Left / Right)
    const movePrimaryItem = useCallback((index: number, direction: 'left' | 'right') => {
        setConfig(prev => {
            const list = [...prev.primaryPaths];
            const targetIndex = direction === 'left' ? index - 1 : index + 1;
            if (targetIndex < 0 || targetIndex >= list.length) return prev;

            const temp = list[index];
            list[index] = list[targetIndex];
            list[targetIndex] = temp;

            return { ...prev, primaryPaths: list };
        });
    }, []);

    // Reorder Secondary Items (Up / Down)
    const moveSecondaryItem = useCallback((index: number, direction: 'up' | 'down') => {
        setConfig(prev => {
            const list = [...prev.secondaryPaths];
            const targetIndex = direction === 'up' ? index - 1 : index + 1;
            if (targetIndex < 0 || targetIndex >= list.length) return prev;

            const temp = list[index];
            list[index] = list[targetIndex];
            list[targetIndex] = temp;

            return { ...prev, secondaryPaths: list };
        });
    }, []);

    // Pin a tab to Primary Bar (Max 6 to prevent layout overflow)
    const pinToPrimary = useCallback((path: string, targetIndex?: number) => {
        setConfig(prev => {
            if (prev.primaryPaths.includes(path)) return prev;
            if (prev.primaryPaths.length >= 7) {
                return prev; // Cap at 7 items max
            }

            const newPrimary = [...prev.primaryPaths];
            if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= newPrimary.length) {
                newPrimary.splice(targetIndex, 0, path);
            } else {
                newPrimary.push(path);
            }

            const newSecondary = prev.secondaryPaths.filter(p => p !== path);
            const newHidden = prev.hiddenPaths.filter(p => p !== path);

            return {
                ...prev,
                primaryPaths: newPrimary,
                secondaryPaths: newSecondary,
                hiddenPaths: newHidden
            };
        });
    }, []);

    // Unpin a tab to Secondary ("More" Dropdown)
    const unpinToSecondary = useCallback((path: string, targetIndex?: number) => {
        setConfig(prev => {
            if (prev.primaryPaths.length <= 1) {
                return prev; // Keep at least 1 primary tab (e.g. Home)
            }

            const newPrimary = prev.primaryPaths.filter(p => p !== path);
            const newSecondary = [...prev.secondaryPaths.filter(p => p !== path)];

            if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= newSecondary.length) {
                newSecondary.splice(targetIndex, 0, path);
            } else {
                newSecondary.push(path);
            }

            return {
                ...prev,
                primaryPaths: newPrimary,
                secondaryPaths: newSecondary
            };
        });
    }, []);

    // Toggle Hide Item
    const toggleHideItem = useCallback((path: string) => {
        setConfig(prev => {
            const isHidden = prev.hiddenPaths.includes(path);
            if (isHidden) {
                // Unhide -> Put back into secondary
                return {
                    ...prev,
                    hiddenPaths: prev.hiddenPaths.filter(p => p !== path),
                    secondaryPaths: prev.secondaryPaths.includes(path) ? prev.secondaryPaths : [...prev.secondaryPaths, path]
                };
            }

            // Cannot hide if it would leave 0 primary items
            if (prev.primaryPaths.includes(path) && prev.primaryPaths.length <= 1) {
                return prev;
            }

            return {
                ...prev,
                primaryPaths: prev.primaryPaths.filter(p => p !== path),
                secondaryPaths: prev.secondaryPaths.filter(p => p !== path),
                hiddenPaths: [...prev.hiddenPaths, path]
            };
        });
    }, []);

    // Toggle Mobile Bottom Nav Sync
    const setSyncWithBottomNav = useCallback((sync: boolean) => {
        setConfig(prev => ({ ...prev, syncWithBottomNav: sync }));
    }, []);

    // Apply Preset
    const applyPreset = useCallback((presetKey: PresetKey) => {
        const preset = NAV_PRESETS[presetKey];
        if (!preset) return;

        setConfig({
            primaryPaths: [...preset.primary],
            secondaryPaths: [...preset.secondary],
            hiddenPaths: [],
            syncWithBottomNav: true
        });
    }, []);

    // Reset to platform defaults
    const resetToDefault = useCallback(() => {
        setConfig(getDefaultConfig());
    }, [getDefaultConfig]);

    const openCustomizer = useCallback(() => setIsCustomizerOpen(true), []);
    const closeCustomizer = useCallback(() => setIsCustomizerOpen(false), []);

    return (
        <NavArrangementContext.Provider
            value={{
                config,
                isCustomizerOpen,
                openCustomizer,
                closeCustomizer,
                primaryItems,
                secondaryItems,
                hiddenItems,
                bottomNavItems,
                allAvailableItems,
                movePrimaryItem,
                moveSecondaryItem,
                pinToPrimary,
                unpinToSecondary,
                toggleHideItem,
                setSyncWithBottomNav,
                applyPreset,
                resetToDefault
            }}
        >
            {children}
        </NavArrangementContext.Provider>
    );
};
