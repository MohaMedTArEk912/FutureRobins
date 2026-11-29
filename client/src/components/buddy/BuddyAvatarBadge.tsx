import React from 'react';
import { Eye } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';

export const BUDDY_TOGGLE_EVENT = 'fr-buddy-toggle';

/** Small Buddy toggle that sits on the corner of an avatar. */
export const BuddyAvatarBadge: React.FC<{ className?: string }> = ({ className = '' }) => {
    const { isBento } = useTheme();
    const { tx } = useLanguage();
    const fire = (e: React.SyntheticEvent) => {
        e.preventDefault();
        e.stopPropagation();
        window.dispatchEvent(new Event(BUDDY_TOGGLE_EVENT));
    };
    return (
        <span
            role="button"
            tabIndex={0}
            title={tx('Buddy', 'رفيقك')}
            aria-label={tx('Buddy', 'رفيقك')}
            onClick={fire}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fire(e);
            }}
            className={`absolute -bottom-1 -right-1 z-10 w-4 h-4 rounded-full flex items-center justify-center cursor-pointer hover:scale-110 transition-transform ${
                isBento
                    ? 'bg-[#fde047] text-black border-2 border-black'
                    : 'bg-[#141210] text-[#bef264] border border-[#bef264]/60'
            } ${className}`}
        >
            <Eye className="w-2.5 h-2.5 pointer-events-none" />
        </span>
    );
};

export default BuddyAvatarBadge;
