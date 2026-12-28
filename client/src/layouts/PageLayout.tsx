import React from 'react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import BottomNav from '../components/BottomNav';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { AmbientBackground } from '../components/AmbientBackground';
import { useTheme } from '../context/ThemeContext';
import { usePersistentShell } from '../context/PersistentShellContext';
import { usePwaStandalone } from '../hooks/usePwaStandalone';

interface PageLayoutProps {
    children: React.ReactNode;
    title?: string;
    showBack?: boolean;
    onBack?: () => void;
}

const PageLayout: React.FC<PageLayoutProps> = ({ children, title, showBack, onBack }) => {
    const { currentUser, logout } = useAuth();
    const navigate = useNavigate();
    const { isBento } = useTheme();
    const { inPersistentShell } = usePersistentShell();
    const { isPwaStandalone } = usePwaStandalone();

    if (inPersistentShell) {
        return (
            <main className={`flex-1 min-h-[calc(100dvh-64px)] relative z-10 w-full ${
                isPwaStandalone ? 'pb-24 pb-safe xl:pb-8' : 'pb-16 xl:pb-0'
            }`}>
                {children}
            </main>
        );
    }

    const handleLogout = () => {
        logout();
        navigate('/login', { replace: true });
    };

    return (
        <div className={`min-h-dvh flex flex-col ${isPwaStandalone ? '' : 'justify-between'} transition-colors duration-200 relative selection:bg-indigo-500/25 dark:selection:bg-[#bef264]/28 ${
            isBento
                ? 'bg-transparent text-black'
                : 'bg-slate-50 dark:bg-[#0a0908] text-slate-900 dark:text-[#f5f3ec]'
        }`}>
            <AmbientBackground />
            <Navbar
                user={currentUser}
                onViewProfile={() => navigate('/profile')}
                onViewLeaderboard={() => navigate('/leaderboard')}
                onLogout={handleLogout}
                title={title || "Future Robins"}
                showBack={showBack}
                onBack={onBack}
                showActions={true}
            />
            <main className={`flex-1 min-h-[calc(100dvh-64px)] relative z-10 ${
                isPwaStandalone ? 'pb-24 pb-safe xl:pb-8' : 'pb-16 xl:pb-0'
            }`}>
                {children}
            </main>
            {!isPwaStandalone && <Footer />}
            <BottomNav />
        </div>
    );
};

export default PageLayout;
