import React, { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import PageLoader from '../components/PageLoader';
import { getAuthReturnPath } from '../lib/navigation';

export const ProtectedRoute: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { currentUser, isLoading } = useAuth();
    const location = useLocation();

    if (isLoading) return <PageLoader />;
    if (!currentUser) {
        const returnTo = getAuthReturnPath(location.pathname + location.search + location.hash);
        let suppressReturn = false;
        try {
            suppressReturn = Boolean(sessionStorage.getItem('suppressRedirectAfterLogin'));
            if (suppressReturn) sessionStorage.removeItem('suppressRedirectAfterLogin');
            else if (returnTo && returnTo !== '/') sessionStorage.setItem('redirectAfterLogin', returnTo);
        } catch {
            // Navigate with router state even if this browser blocks storage.
        }
        return <Navigate to="/login" replace state={suppressReturn ? null : { returnTo }} />;
    }

    return <>{children}</>;
};

export const AdminRoute: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { currentUser, isAdmin, isLoading } = useAuth();
    if (isLoading) return <PageLoader />;
    if (!currentUser || !isAdmin) return <Navigate to="/" replace />; // Redirect non-admins to dashboard
    return <>{children}</>;
};

export const StaffRoute: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { currentUser, isAdmin, isTeacher, isLoading } = useAuth();
    if (isLoading) return <PageLoader />;
    if (!currentUser || (!isAdmin && !isTeacher)) return <Navigate to="/" replace />;
    return <>{children}</>;
};
