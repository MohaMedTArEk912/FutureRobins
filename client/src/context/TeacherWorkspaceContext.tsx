/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';
import { useNotification } from './NotificationContext';
import type { Clan, ClassSummary } from '../types';
import type { TeacherSectionId } from '../components/teacher/teacherTheme';

interface TeacherWorkspaceContextType {
    activeSection: TeacherSectionId;
    setActiveSection: React.Dispatch<React.SetStateAction<TeacherSectionId>>;
    navigateToSection: (section: TeacherSectionId, preferredClassId?: string) => void;
    myClasses: ClassSummary[];
    setMyClasses: React.Dispatch<React.SetStateAction<ClassSummary[]>>;
    loadingClasses: boolean;
    selectedClassId: string;
    setSelectedClassId: React.Dispatch<React.SetStateAction<string>>;
    activeClan: Clan | null;
    setActiveClan: React.Dispatch<React.SetStateAction<Clan | null>>;
    loadingActiveClan: boolean;
    activeClanError: string | null;
    isClassReady: boolean;
    loadMyClasses: (preferredId?: string) => Promise<void>;
    loadActiveClan: (clanId: string, forceRefresh?: boolean) => Promise<void>;
    sidebarCollapsed: boolean;
    setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
    mobileDrawerOpen: boolean;
    setMobileDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const globalTeacherWorkspaceStore = globalThis as { __quizTeacherWorkspaceContext?: React.Context<TeacherWorkspaceContextType | undefined> };
const TeacherWorkspaceContext = import.meta.env.DEV
    ? (globalTeacherWorkspaceStore.__quizTeacherWorkspaceContext ??= createContext<TeacherWorkspaceContextType | undefined>(undefined))
    : createContext<TeacherWorkspaceContextType | undefined>(undefined);

export const useTeacherWorkspace = () => {
    const context = useContext(TeacherWorkspaceContext);
    if (!context) {
        throw new Error('useTeacherWorkspace must be used within a TeacherWorkspaceProvider');
    }
    return context;
};

const TEACHER_SECTION_STORAGE_KEY = 'fr_teacher_section';
const TEACHER_CLASS_STORAGE_KEY = 'fr_teacher_class_id';
const TEACHER_SIDEBAR_COLLAPSED_KEY = 'fr_teacher_sidebar_collapsed';
const ALLOWED_TEACHER_SECTIONS: TeacherSectionId[] = [
    'overview', 'my_classes', 'sessions', 'presentations',
    'board_studio', 'analytics', 'ai_studio', 'students', 'chat', 'library'
];

export const TeacherWorkspaceProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { currentUser } = useAuth();
    const { showNotification } = useNotification();
    const navigate = useNavigate();
    const location = useLocation();

    const isTeacher = currentUser?.role === 'teacher';
    const userId = currentUser?.userId || '';
    const userClanId = currentUser?.clanId || '';

    const [activeSection, setActiveSection] = useState<TeacherSectionId>(() => {
        if (typeof window === 'undefined') return 'overview';
        try {
            const raw = sessionStorage.getItem(TEACHER_SECTION_STORAGE_KEY);
            return raw && ALLOWED_TEACHER_SECTIONS.includes(raw as TeacherSectionId)
                ? (raw as TeacherSectionId)
                : 'overview';
        } catch {
            return 'overview';
        }
    });
    useEffect(() => {
        try {
            sessionStorage.setItem(TEACHER_SECTION_STORAGE_KEY, activeSection);
        } catch {
            // ignore storage errors
        }
    }, [activeSection]);

    const [myClasses, setMyClasses] = useState<ClassSummary[]>([]);
    const [loadingClasses, setLoadingClasses] = useState(false);
    const [selectedClassId, setSelectedClassId] = useState<string>(() => {
        if (typeof window === 'undefined') return '';
        try {
            return sessionStorage.getItem(TEACHER_CLASS_STORAGE_KEY) || '';
        } catch {
            return '';
        }
    });
    useEffect(() => {
        try {
            if (selectedClassId) sessionStorage.setItem(TEACHER_CLASS_STORAGE_KEY, selectedClassId);
            else sessionStorage.removeItem(TEACHER_CLASS_STORAGE_KEY);
        } catch {
            // ignore storage errors
        }
    }, [selectedClassId]);
    const [activeClan, setActiveClan] = useState<Clan | null>(null);
    const [loadingActiveClan, setLoadingActiveClan] = useState(false);
    const [activeClanError, setActiveClanError] = useState<string | null>(null);
    const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        try {
            return localStorage.getItem(TEACHER_SIDEBAR_COLLAPSED_KEY) === 'true';
        } catch {
            return false;
        }
    });
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

    useEffect(() => {
        try {
            localStorage.setItem(TEACHER_SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
        } catch {
            // ignore storage errors
        }
    }, [sidebarCollapsed]);

    const selectedClassIdRef = useRef(selectedClassId);
    useEffect(() => {
        selectedClassIdRef.current = selectedClassId;
    }, [selectedClassId]);

    const activeClanRequestIdRef = useRef(0);
    const activeClanAbortRef = useRef<AbortController | null>(null);

    const loadMyClasses = useCallback(async (preferredId?: string) => {
        if (!isTeacher || !userId) {
            setMyClasses([]);
            setSelectedClassId('');
            return;
        }
        setLoadingClasses(true);
        try {
            const list = await api.getMyClasses(userId);
            const isDemoViewer = userId === 'demo_student' || userId === 'demo_teacher';
            const classes = (Array.isArray(list) ? list : []).filter(
                (c) => isDemoViewer || (c.tag !== 'DEMO' && c.name !== 'Live Demo Cohort' && c.leaderId !== 'demo_teacher')
            );
            setMyClasses(classes);
            setSelectedClassId(prev => {
                const targetId = preferredId || prev || userClanId || classes[0]?.clanId || '';
                if (targetId && classes.some(c => c.clanId === targetId)) {
                    return targetId;
                }
                return classes[0]?.clanId || '';
            });
        } catch (err) {
            console.error('Failed to load teacher classes:', err);
        } finally {
            setLoadingClasses(false);
        }
    }, [isTeacher, userId, userClanId]);

    const loadActiveClan = useCallback(async (clanId: string, forceRefresh = false) => {
        activeClanAbortRef.current?.abort();
        activeClanAbortRef.current = null;
        const reqId = ++activeClanRequestIdRef.current;

        if (!isTeacher || !userId || !clanId) {
            setActiveClan(null);
            setActiveClanError(null);
            setLoadingActiveClan(false);
            return;
        }

        const controller = new AbortController();
        activeClanAbortRef.current = controller;

        setActiveClanError(null);
        setActiveClan(prev => (prev?.clanId === clanId ? prev : null));
        setLoadingActiveClan(true);
        try {
            const data = await api.getClan(clanId, userId, forceRefresh, { signal: controller.signal });
            if (
                controller.signal.aborted ||
                reqId !== activeClanRequestIdRef.current ||
                selectedClassIdRef.current !== clanId
            ) {
                return;
            }
            setActiveClan(data);
            setActiveClanError(null);
        } catch (err) {
            if (
                controller.signal.aborted ||
                reqId !== activeClanRequestIdRef.current ||
                selectedClassIdRef.current !== clanId
            ) {
                return;
            }
            const message = err instanceof Error ? err.message : 'Failed to load class details';
            setActiveClan(null);
            setActiveClanError(message);
            showNotification('error', message);
        } finally {
            if (reqId === activeClanRequestIdRef.current) {
                setLoadingActiveClan(false);
            }
        }
    }, [isTeacher, userId, showNotification]);

    useEffect(() => {
        if (isTeacher && userId) {
            loadMyClasses();
        } else {
            activeClanAbortRef.current?.abort();
            activeClanAbortRef.current = null;
            activeClanRequestIdRef.current += 1;
            setMyClasses([]);
            setSelectedClassId('');
            setActiveClan(null);
            setActiveClanError(null);
            setLoadingActiveClan(false);
        }
    }, [isTeacher, userId, loadMyClasses]);

    useEffect(() => {
        if (isTeacher && selectedClassId) {
            void loadActiveClan(selectedClassId);
        } else {
            activeClanAbortRef.current?.abort();
            activeClanAbortRef.current = null;
            activeClanRequestIdRef.current += 1;
            setActiveClan(null);
            setActiveClanError(null);
            setLoadingActiveClan(false);
        }
        return () => {
            activeClanAbortRef.current?.abort();
        };
    }, [isTeacher, selectedClassId, loadActiveClan]);

    const isClassReady = Boolean(
        selectedClassId &&
        activeClan &&
        activeClan.clanId === selectedClassId &&
        !loadingActiveClan &&
        !activeClanError
    );

    const navigateToSection = useCallback((section: TeacherSectionId, preferredClassId?: string) => {
        if (preferredClassId) {
            setSelectedClassId(preferredClassId);
        }
        setActiveSection(section);
        setMobileDrawerOpen(false);
        const onDashboard = location.pathname === '/' || location.pathname === '/dashboard' || location.pathname === '/teacher';
        if (!onDashboard) {
            navigate('/');
        }
    }, [location.pathname, navigate]);

    // Honor deep-link query params from Teacher Studio notifications (e.g. /teacher?section=students&classId=...)
    useEffect(() => {
        if (!isTeacher || !location.search) return;
        const params = new URLSearchParams(location.search);
        const rawSection = params.get('section');
        const rawClassId = params.get('classId');
        const validSection = rawSection && ALLOWED_TEACHER_SECTIONS.includes(rawSection as TeacherSectionId)
            ? (rawSection as TeacherSectionId)
            : null;
        if (!validSection && !rawClassId) return;

        if (validSection) params.delete('section');
        if (rawClassId) params.delete('classId');
        const cleanSearch = params.toString();

        let cancelled = false;
        void Promise.resolve().then(() => {
            if (cancelled) return;
            if (validSection) setActiveSection(validSection);
            if (rawClassId) setSelectedClassId(rawClassId);
            navigate(
                { pathname: location.pathname === '/teacher' ? '/' : location.pathname, search: cleanSearch ? `?${cleanSearch}` : '' },
                { replace: true }
            );
        });
        return () => {
            cancelled = true;
        };
    }, [isTeacher, location.pathname, location.search, navigate]);

    return (
        <TeacherWorkspaceContext.Provider
            value={{
                activeSection,
                setActiveSection,
                navigateToSection,
                myClasses,
                setMyClasses,
                loadingClasses,
                selectedClassId,
                setSelectedClassId,
                activeClan,
                setActiveClan,
                loadingActiveClan,
                activeClanError,
                isClassReady,
                loadMyClasses,
                loadActiveClan,
                sidebarCollapsed,
                setSidebarCollapsed,
                mobileDrawerOpen,
                setMobileDrawerOpen
            }}
        >
            {children}
        </TeacherWorkspaceContext.Provider>
    );
};
