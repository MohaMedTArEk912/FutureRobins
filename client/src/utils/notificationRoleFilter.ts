import type { AppNotification } from '../types';

export type EffectiveNotificationRole = 'student' | 'teacher' | 'admin';

const STUDENT_ONLY_TYPES = new Set<string>([
    'new_quiz',
    'homework_alert',
    'class_invite',
    'request_approved',
    'request_rejected',
    'tournament_invite'
]);

const TEACHER_ONLY_TYPES = new Set<string>([
    'class_join_request',
    'class_member_joined',
    'class_assigned'
]);

const ADMIN_ONLY_TYPES = new Set<string>([
    'track_request',
    're_request',
    'review_pending',
    'tournament_request'
]);

export function normalizeNotificationRole(role?: string | null): EffectiveNotificationRole {
    const clean = (role || '').toLowerCase().trim();
    if (clean === 'admin') return 'admin';
    if (clean === 'teacher') return 'teacher';
    return 'student';
}

export function inferNotificationRecipientRole(
    notif?: Partial<AppNotification> | null
): EffectiveNotificationRole | 'all' {
    if (!notif) return 'all';

    const explicit = notif.recipientRole;
    if (explicit === 'admin' || explicit === 'teacher' || explicit === 'student') {
        return explicit;
    }

    const type = String(notif.type || '');
    const link = String(notif.link || '').trim();

    if (ADMIN_ONLY_TYPES.has(type) || link.startsWith('/admin')) {
        return 'admin';
    }

    if (
        TEACHER_ONLY_TYPES.has(type) ||
        link.startsWith('/teacher') ||
        link.startsWith('/?section=')
    ) {
        return 'teacher';
    }

    if (
        STUDENT_ONLY_TYPES.has(type) ||
        link.startsWith('/quizzes') ||
        link.startsWith('/quiz/') ||
        link.startsWith('/tracks') ||
        link.startsWith('/classes') ||
        link.startsWith('/clans') ||
        link.startsWith('/tournaments')
    ) {
        return 'student';
    }

    return 'all';
}

export function isNotificationForUserRole(
    notif: Partial<AppNotification> | null | undefined,
    userId?: string | null,
    role?: string | null
): boolean {
    if (!notif || !userId || userId === 'guest') return false;

    const isBroadcast = !notif.recipientId || notif.recipientId === 'all';
    if (!isBroadcast && notif.recipientId !== userId) {
        return false;
    }

    if (isBroadcast && notif.senderId && notif.senderId === userId) {
        return false;
    }

    const effectiveUserRole = normalizeNotificationRole(role);
    const intendedRole = inferNotificationRecipientRole(notif);

    if (intendedRole !== 'all' && intendedRole !== effectiveUserRole) {
        return false;
    }

    return true;
}
