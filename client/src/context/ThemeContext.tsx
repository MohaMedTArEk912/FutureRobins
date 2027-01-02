/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import ThemeSelectionModal from '../components/ThemeSelectionModal';

export type AppTheme = 'bento' | 'dark';

interface ThemeContextType {
    theme: AppTheme;
    isDark: boolean;
    isBento: boolean;
    setTheme: (theme: AppTheme) => void;
    openThemeModal: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within ThemeProvider');
    }
    return context;
};

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
    const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);

    const [theme, setThemeState] = useState<AppTheme>(() => {
        // Check localStorage then sessionStorage; default to Neo-Brutalist ('bento')
        try {
            const saved = localStorage.getItem('theme') || sessionStorage.getItem('theme');
            if (saved === 'dark' || saved === 'bento') {
                return saved;
            }
            if (saved) {
                localStorage.setItem('theme', 'bento');
                sessionStorage.setItem('theme', 'bento');
            }
        } catch {
            // Storage access safeguard
        }
        return 'bento';
    });

    useEffect(() => {
        // Apply theme to document (Neo-Brutalist bento or Noir Studio dark)
        const root = document.documentElement;
        const themeColor = theme === 'bento' ? '#f5f3ec' : '#0a0908';
        if (theme === 'bento') {
            root.setAttribute('data-layout', 'bento');
            root.setAttribute('data-theme', 'bento');
            root.classList.remove('dark');
            root.classList.add('bento');
        } else {
            root.removeAttribute('data-layout');
            root.setAttribute('data-theme', 'dark');
            root.classList.remove('bento');
            root.classList.add('dark');
        }
        const metaThemeColor = document.querySelector('meta[name="theme-color"]');
        if (metaThemeColor) {
            metaThemeColor.setAttribute('content', themeColor);
        }
    }, [theme]);

    const setTheme = (nextTheme: AppTheme) => {
        setThemeState(nextTheme);
        try {
            localStorage.setItem('theme', nextTheme);
            sessionStorage.setItem('theme', nextTheme);
        } catch {
            // Storage access safeguard
        }
    };

    const openThemeModal = () => setIsThemeModalOpen(true);
    const closeThemeModal = () => setIsThemeModalOpen(false);

    const isDark = theme === 'dark';
    const isBento = theme === 'bento';

    return (
        <ThemeContext.Provider value={{
            theme,
            isDark,
            isBento,
            setTheme,
            openThemeModal
        }}>
            {children}
            <ThemeSelectionModal
                isOpen={isThemeModalOpen}
                onClose={closeThemeModal}
            />
        </ThemeContext.Provider>
    );
};
