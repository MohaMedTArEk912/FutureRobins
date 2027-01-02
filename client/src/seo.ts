export const SITE_NAME = 'Quiz Platform';
export const SOCIAL_IMAGE_ALT = 'Quiz Platform — Competitive programming quizzes, tournaments, live arena, and daily coding challenges.';
export const SOCIAL_IMAGE_WIDTH = 1200;
export const SOCIAL_IMAGE_HEIGHT = 630;

export const PUBLIC_PAGES = {
    '/': {
        title: 'Competitive Programming Quizzes & Coding Challenges | Quiz Platform',
        description: 'Compete on programming quizzes in your active track, solve daily coding challenges, climb global leaderboards, and battle in live tournaments.'
    },
    '/leaderboard': {
        title: 'Global Quiz Leaderboard | Quiz Platform',
        description: 'Compare quiz scores and winning streaks with other players and see where you rank on the global leaderboard.'
    },
    '/tournaments': {
        title: 'Live Quiz Tournaments | Quiz Platform',
        description: 'Find upcoming programming tournaments, join a live competition, and check the standings as you play.'
    },
    '/live-arena': {
        title: 'Live Multiplayer Quizzes | Quiz Platform',
        description: 'Host a quiz or enter a room PIN to compete live. Take turns answering questions or race to answer at the same time.'
    }
};

export type PublicPath = keyof typeof PUBLIC_PAGES;

export const PUBLIC_ALIASES: Readonly<Record<string, PublicPath>> = {
    '/dashboard': '/',
    '/quizzes': '/'
};

export function getPublicPath(pathname: string): PublicPath | undefined {
    const path = pathname.replace(/\/+$/, '').toLowerCase() || '/';
    if (Object.prototype.hasOwnProperty.call(PUBLIC_ALIASES, path)) return PUBLIC_ALIASES[path];
    if (Object.prototype.hasOwnProperty.call(PUBLIC_PAGES, path)) return path as PublicPath;
}
