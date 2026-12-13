import React from 'react';
import RegisterScreen from '../components/RegisterScreen';
import { useAuth } from '../context/AuthContext';
import { useLocation, useNavigate } from 'react-router-dom';
import type { UserData } from '../lib/api';
import { consumeAuthReturnPath } from '../lib/navigation';

const RegisterPage: React.FC = () => {
    const { completeAuthSession } = useAuth();
    const navigate = useNavigate();
    const returnTo = (useLocation().state as { returnTo?: unknown } | null)?.returnTo;

    const handleVerified = (user: UserData, token: string) => {
        const result = completeAuthSession(user, token);
        const destination = consumeAuthReturnPath(returnTo);
        const isAdmin = Boolean(result?.isAdmin || result?.user?.role === 'admin');
        navigate(isAdmin ? '/admin' : destination || '/', { replace: true });
    };

    return (
        <RegisterScreen
            onVerified={handleVerified}
            onSwitchToLogin={() => navigate('/login', { state: { returnTo } })}
        />
    );
};

export default RegisterPage;
