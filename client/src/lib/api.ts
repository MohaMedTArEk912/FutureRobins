import type {
    UserData,
    AttemptData,
    Quiz,
    Badge,
    BadgeDefinition,
    ChallengeData,
    ShopItem,
    SkillTrack,
    Tournament,
    TournamentParticipant,
    TournamentLiveSession,
    TournamentLeaderboardEntry,
    TournamentLeaderboardResponse,
    TournamentHistoryItem,
    TeacherReviewData,
    Clan,
    ClanLeaderboardEntry,
    ClanLogo,
    ClanAnnouncement,
    ClanChatMessage,
    ClassSummary,
    ClassInvitePreview,
    ClassHomeworkStatusResponse,
    MotionPresentation,
    DailyChallengeDef,
    BadgeNode,
    BadgeTree,
    BadgeTreeNode,
    QuizSessionResponse,
    PoolProgressData,
    QuestionPoolProgress,
    Subject,
    TrackRequest,
    AppNotification,
    QuestionAnalyticsResponse,
    QuestionAnalyticsItem,
    DetailedAttemptData,
    CohortAnalyticsResponse,
    LiveProctoringResponse,
    SupportTicket,
    ClassAnalyticsResponse,
    GenerateQuestionsFromSlidesResponse,
    GeneratedSlideQuestion,
    TeacherAiToolkitResponse,
    ClassroomMode,
    ClassroomRoomState,
    ClassroomLobbySummary
} from '../types';
import { fetchWithFallback } from './apiRetry';

export type {
    UserData,
    AttemptData,
    Quiz,
    BadgeDefinition,
    ChallengeData,
    QuizSessionResponse,
    PoolProgressData,
    QuestionPoolProgress,
    ShopItem,
    SkillTrack,
    Tournament,
    TournamentParticipant,
    TournamentLiveSession,
    TournamentLeaderboardEntry,
    TournamentLeaderboardResponse,
    TournamentHistoryItem,
    TeacherReviewData,
    Clan,
    ClanAnnouncement,
    DailyChallengeDef,
    BadgeNode,
    BadgeTree,
    BadgeTreeNode,
    Subject,
    TrackRequest,
    AppNotification,
    CohortAnalyticsResponse,
    LiveProctoringResponse,
    QuestionAnalyticsResponse,
    QuestionAnalyticsItem,
    DetailedAttemptData,
    SupportTicket
};

const getStoredToken = () => {
    try {
        const session = sessionStorage.getItem('userSession') || localStorage.getItem('userSession');
        if (!session) return null;
        const parsed = JSON.parse(session);
        return parsed.token ?? null;
    } catch (error) {
        console.warn('Failed to read session token', error);
        return null;
    }
};

const getHeaders = (tokenOrOptions?: string | { token?: string; userId?: string }) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const options = typeof tokenOrOptions === 'string' ? { userId: tokenOrOptions } : tokenOrOptions ?? {};

    const token = options.token ?? getStoredToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    if (options.userId) {
        headers['x-user-id'] = options.userId; // Legacy header kept for backward compatibility
    }

    return headers;
};

// Client-side in-memory cache for clan acceleration (30s TTL)
interface ClanCacheEntry<T> {
    data: T;
    timestamp: number;
}
const clanClientCache = new Map<string, ClanCacheEntry<unknown>>();
const CLAN_CLIENT_CACHE_TTL = 30000;

export function getCachedClanData<T>(key: string): T | null {
    const entry = clanClientCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > CLAN_CLIENT_CACHE_TTL) {
        clanClientCache.delete(key);
        return null;
    }
    return entry.data as T;
}

export function setCachedClanData<T>(key: string, data: T): void {
    clanClientCache.set(key, { data, timestamp: Date.now() });
}

export function invalidateClanClientCache(clanId?: string): void {
    if (clanId) {
        clanClientCache.delete(`clan_${clanId}`);
    }
    clanClientCache.delete('clan_leaderboard');
    for (const key of Array.from(clanClientCache.keys())) {
        if (key.startsWith('clan_search_')) {
            clanClientCache.delete(key);
        }
    }
}

export const api = {
    async register(userData: Partial<UserData>) {
        const response = await fetchWithFallback('/register', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(userData),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Registration failed');
        }
        return data;
    },

    async requestRegistrationVerification(userData: { userId: string; name: string; email: string; password: string; gender?: 'male' | 'female' }): Promise<{
        requiresVerification: boolean;
        email: string;
        message: string;
        deliveryStatus?: 'sent' | 'simulated';
        previewUrl?: string;
    }> {
        const response = await fetchWithFallback('/register/request-verification', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(userData),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to send verification email');
        }
        return data;
    },

    async verifyRegistration(payload: { email: string; otp?: string; code?: string; token?: string }): Promise<{
        user?: UserData;
        token?: string;
        alreadyVerified?: boolean;
        message?: string;
    }> {
        const response = await fetchWithFallback('/register/verify', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Email verification failed');
        }
        return data;
    },

    async login(credentials: { email: string; password: string }) {
        const response = await fetchWithFallback('/login', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(credentials),
        });

        if (!response.ok) {
            let errorMessage = 'Login failed';
            try {
                const text = await response.text();
                try {
                    const error = JSON.parse(text);
                    errorMessage = error.message || errorMessage;
                } catch {
                    // If JSON parse fails, it's likely an HTML error page or plain text
                    console.error('Non-JSON response received:', text);
                    errorMessage = `Server Error (${response.status}): The server returned an invalid response.`;
                }
            } catch (e) {
                console.error('Failed to read response body:', e);
            }
            throw new Error(errorMessage);
        }
        return response.json();
    },

    async googleLogin(googleData: { email: string; name: string; googleId: string }) {
        const response = await fetchWithFallback('/auth/google', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(googleData),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Google login failed');
        }
        return response.json();
    },

    async demoLogin(options?: { role?: 'student' | 'teacher'; preferredLanguage?: 'en' | 'ar-EG'; name?: string }) {
        const response = await fetchWithFallback('/auth/demo', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(options || {}),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to start live demo session');
        }
        return data as { user: UserData; token: string; demo?: boolean };
    },

    async updateUser(userId: string, updates: Partial<UserData>) {
        const response = await fetchWithFallback(`/users/${encodeURIComponent(userId)}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(updates),
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || `Failed to update user (${response.status})`);
        }
        return response.json();
    },

    async deleteUser(userId: string, adminId: string) {
        if (!userId || userId === 'undefined') {
            throw new Error('Valid User ID is required to delete a user');
        }
        const response = await fetchWithFallback(`/users/${userId}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) {
            let errorMsg = 'Failed to delete user';
            try {
                const error = await response.json();
                errorMsg = error.message || errorMsg;
            } catch {
                errorMsg = `Failed to delete user (${response.status})`;
            }
            throw new Error(errorMsg);
        }
        return response.json().catch(() => ({ success: true }));
    },

    async saveAttempt(attemptData: AttemptData) {
        const response = await fetchWithFallback('/attempts', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(attemptData),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to save attempt');
        }
        return response.json();
    },

    async getQuizzes(subjectId?: string, includeHidden = false) {
        const params = new URLSearchParams();
        if (subjectId) params.set('subjectId', subjectId);
        if (includeHidden) params.set('includeHidden', 'true');

        const url = `/quizzes${params.toString() ? `?${params.toString()}` : ''}`;
        const response = await fetchWithFallback(url);
        if (!response.ok) {
            let errorMessage = 'Failed to load quizzes';
            try {
                const text = await response.text();
                try {
                    const errorData = JSON.parse(text);
                    errorMessage = errorData.message || errorMessage;
                    console.error('SERVER ERROR (getQuizzes):', errorData);
                } catch {
                    console.error('SERVER ERROR (getQuizzes) [Non-JSON]:', text);
                    errorMessage = `Server Error (${response.status})`;
                }
            } catch (e) {
                console.error('Failed to read response body:', e);
            }
            throw new Error(errorMessage);
        }
        return response.json();
    },

    async getQuizSession(quizId: string, userId?: string): Promise<QuizSessionResponse> {
        const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
        const response = await fetchWithFallback(`/quizzes/${encodeURIComponent(quizId)}/session${query}`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to load quiz session');
        }
        return response.json();
    },

    async getPoolProgress(quizId: string, userId: string): Promise<PoolProgressData> {
        const response = await fetchWithFallback(`/quizzes/${encodeURIComponent(quizId)}/pool-progress?userId=${encodeURIComponent(userId)}`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to load pool progress');
        }
        return response.json();
    },

    async resetPoolProgress(quizId: string, userId: string): Promise<{ message: string; quizId: string }> {
        const response = await fetchWithFallback(`/quizzes/${encodeURIComponent(quizId)}/reset-pool-progress`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ userId })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to reset pool progress');
        }
        return response.json();
    },

    async createQuiz(quizData: Partial<Quiz>, adminId: string) {
        const response = await fetchWithFallback('/quizzes', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(quizData),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to create quiz');
        }
        return response.json();
    },

    async adminCreateUser(userData: Partial<UserData>, adminId: string) {
        const response = await fetchWithFallback('/admin/create-user', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(userData),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to create user');
        }
        return response.json();
    },

    async importQuizzes(quizData: unknown, adminId: string) {
        const response = await fetchWithFallback('/quizzes/import', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(quizData),
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            const detailedMessage = Array.isArray(error.errors) && error.errors.length > 0
                ? `${error.message || 'Failed to import quizzes'}: ${error.errors.join(', ')}`
                : (error.message || 'Failed to import quizzes');
            throw new Error(detailedMessage);
        }
        return response.json();
    },

    async updateQuiz(id: string, updates: Partial<Quiz>, adminId: string) {
        const response = await fetchWithFallback(`/quizzes/${id}`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(updates),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to update quiz');
        }
        return response.json();
    },

    async deleteQuiz(id: string, adminId: string) {
        const response = await fetchWithFallback(`/quizzes/${id}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to delete quiz');
        }
        return response.json();
    },

    async getData(adminId: string) {
        const response = await fetchWithFallback('/data', {
            headers: getHeaders(adminId)
        });
        if (!response.ok) {
            throw new Error('Failed to load data');
        }
        return response.json();
    },

    async getUserData(userId: string) {
        const response = await fetchWithFallback('/user/data', {
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            throw new Error('Failed to load data');
        }
        return response.json();
    },

    async getPublicUserProfile(targetUserId: string, currentUserId?: string) {
        const response = await fetchWithFallback(`/users/${encodeURIComponent(targetUserId)}/public`, {
            headers: getHeaders(currentUserId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch user profile');
        }
        return response.json();
    },

    async getBadges(): Promise<{ success: boolean; data: BadgeDefinition[] }> {
        const response = await fetchWithFallback('/badges');
        if (!response.ok) throw new Error('Failed to fetch badges');
        const data = await response.json();
        return { success: true, data: Array.isArray(data) ? data : (data.badges || []) };
    },

    async createBadge(badgeData: BadgeDefinition, adminId: string) {
        const response = await fetchWithFallback('/badges', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(badgeData),
        });
        if (!response.ok) throw new Error('Failed to create badge');
        return response.json();
    },

    async deleteBadge(id: string, adminId: string) {
        const response = await fetchWithFallback(`/badges/${id}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to delete badge');
        return response.json();
    },

    async seedBadges(adminId?: string): Promise<{ success: boolean; message: string; count?: number; badges?: BadgeDefinition[] }> {
        const response = await fetchWithFallback('/badges/seed', {
            method: 'POST',
            headers: getHeaders(adminId)
        });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to seed badges');
        }
        return response.json();
    },

    async evaluateBadges(userId?: string): Promise<{ success: boolean; newlyUnlocked: Badge[]; newBadges: Badge[]; user?: UserData; xpGained?: number }> {
        const response = await fetchWithFallback('/badges/evaluate', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ userId })
        });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to evaluate badges');
        }
        const data = await response.json();
        const newlyUnlocked: Badge[] = data.newlyUnlocked || data.newBadges || [];
        return {
            success: true,
            newlyUnlocked,
            newBadges: newlyUnlocked,
            user: data.user,
            xpGained: newlyUnlocked.reduce((sum: number, b: Badge) => sum + (b.xpReward || 0), 0)
        };
    },

    async equipBadge(badgeId: string | null, userId?: string): Promise<{ success: boolean; equippedBadgeId: string | null; user?: UserData }> {
        const response = await fetchWithFallback('/badges/equip', {
            method: 'PUT',
            headers: getHeaders(userId),
            body: JSON.stringify({ badgeId, userId })
        });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.message || 'Failed to equip badge');
        }
        return response.json();
    },

    async getPendingReviews() {
        const response = await fetchWithFallback('/reviews/pending');
        if (!response.ok) throw new Error('Failed to fetch pending reviews');
        return response.json();
    },

    async submitReview(
        attemptId: string,
        reviewData: {
            feedback: Record<string, unknown>;
            scoreAdjustment?: number;
            questionScores?: Record<string | number, number>;
        },
        adminId: string
    ) {
        const response = await fetchWithFallback(`/reviews/${attemptId}`, {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(reviewData),
        });
        if (!response.ok) throw new Error('Failed to submit review');
        return response.json();
    },

    // Password Management
    async forgotPassword(email: string): Promise<{ message: string; deliveryStatus?: 'sent' | 'simulated'; previewUrl?: string }> {
        const response = await fetchWithFallback('/forgot-password', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ email }),
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to send reset code');
        }
        return response.json();
    },

    async verifyResetCode(email: string, code: string): Promise<{ valid: boolean; message: string }> {
        const response = await fetchWithFallback('/verify-reset-code', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ email, code }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Invalid verification code');
        }
        return data;
    },

    async resetPassword(email: string, newPassword: string, code?: string) {
        const response = await fetchWithFallback('/reset-password', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ email, newPassword, code }),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to reset password');
        }
        return response.json();
    },

    async emailQuizResult(data: {
        email?: string;
        name?: string;
        quizTitle: string;
        score: number;
        totalQuestions: number;
        percentage: number;
        passed: boolean;
        timeTaken: number;
    }) {
        const response = await fetchWithFallback('/attempts/email-result', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to email scorecard');
        }
        return response.json();
    },

    async changePassword(email: string, currentPassword: string, newPassword: string) {
        const response = await fetchWithFallback('/change-password', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ email, currentPassword, newPassword }),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to change password');
        }
        return response.json();
    },

    async adminChangeUserPassword(userId: string, newPassword: string, adminId: string) {
        const response = await fetchWithFallback('/admin/change-user-password', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify({ userId, newPassword }),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to change user password');
        }
        return response.json();
    },

    async verifySession(token?: string) {
        const resolvedToken = token || getStoredToken();
        const response = await fetchWithFallback('/verify-session', {
            method: 'POST',
            headers: getHeaders({ token: resolvedToken ?? undefined }),
            body: JSON.stringify({ token: resolvedToken }),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Session verification failed');
        }
        return response.json();
    },

    // Social & Multiplayer
    async sendFriendRequest(targetUserId: string) {
        const response = await fetchWithFallback('/friends/request', {
            method: 'POST',
            headers: getHeaders(sessionStorage.getItem('userSession') ? JSON.parse(sessionStorage.getItem('userSession')!).user.userId : undefined),
            body: JSON.stringify({ targetUserId }),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to send request');
        }
        return response.json();
    },

    async respondToFriendRequest(fromUserId: string, action: 'accept' | 'reject') {
        const response = await fetchWithFallback('/friends/respond', {
            method: 'POST',
            headers: getHeaders(sessionStorage.getItem('userSession') ? JSON.parse(sessionStorage.getItem('userSession')!).user.userId : undefined),
            body: JSON.stringify({ fromUserId, action }),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to respond');
        }
        return response.json();
    },

    async searchUsers(query: string) {
        const params = new URLSearchParams({ query });
        const response = await fetchWithFallback(`/users/search?${params}`, {
            headers: getHeaders(sessionStorage.getItem('userSession') ? JSON.parse(sessionStorage.getItem('userSession')!).user.userId : undefined)
        });
        if (!response.ok) {
            throw new Error('Search failed');
        }
        return response.json();
    },

    // Async Challenges
    async createChallenge(toId: string, quizId: string, userId: string) {
        const response = await fetchWithFallback('/challenges', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ toId, quizId }),
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to create challenge');
        }
        return response.json();
    },

    async getChallenge(token: string) {
        const response = await fetchWithFallback(`/challenges/${token}`);
        if (!response.ok) {
            throw new Error('Challenge not found');
        }
        return response.json();
    },

    async submitChallengeResult(token: string, result: { score: number; percentage: number; timeTaken: number }, userId: string) {
        const response = await fetchWithFallback(`/challenges/${token}/submit`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify(result),
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to submit challenge result');
        }
        return response.json();
    },

    async listChallenges(userId: string) {
        const response = await fetchWithFallback('/challenges', {
            headers: getHeaders(userId),
        });
        if (!response.ok) {
            throw new Error('Failed to fetch challenges');
        }
        return response.json();
    },

    // Shop & Economy
    async getShopItems(): Promise<ShopItem[]> {
        const response = await fetchWithFallback('/shop/items');
        if (!response.ok) throw new Error('Failed to fetch shop items');
        return response.json();
    },

    async addShopItem(item: Omit<ShopItem, 'itemId'>, adminId: string): Promise<ShopItem> {
        const response = await fetchWithFallback('/shop/items', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(item),
        });
        if (!response.ok) throw new Error('Failed to create shop item');
        return response.json();
    },

    async updateShopItem(itemId: string, item: ShopItem, adminId: string) {
        const response = await fetchWithFallback(`/shop/items/${itemId}`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(item),
        });
        if (!response.ok) throw new Error('Failed to update shop item');
        return response.json();
    },

    async deleteShopItem(itemId: string, adminId: string) {
        const response = await fetchWithFallback(`/shop/items/${itemId}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to delete shop item');
        return response.json();
    },

    async purchaseItem(itemId: string, userId: string) {
        const response = await fetchWithFallback('/shop/purchase', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ itemId }),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to purchase item');
        }
        return response.json();
    },



    // Daily Compiler Challenge
    async getDailyChallenge(userId: string, date?: string) {
        const url = date ? `/daily-challenge?date=${encodeURIComponent(date)}` : '/daily-challenge';
        const response = await fetchWithFallback(url, {
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to load daily challenge');
        }
        return response.json();
    },

    async getDailyChallengeCalendar(userId: string, month?: number, year?: number) {
        const params = new URLSearchParams();
        if (month !== undefined) params.append('month', month.toString());
        if (year !== undefined) params.append('year', year.toString());
        const query = params.toString() ? `?${params.toString()}` : '';
        const response = await fetchWithFallback(`/daily-challenge/calendar${query}`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to load challenge calendar');
        }
        return response.json();
    },

    async submitCompilerAnswer(code: string, userId: string, questionId?: string, tier?: string, date?: string) {
        const response = await fetchWithFallback('/daily-challenge/submit', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ code, questionId, tier, date })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to submit code');
        }
        return response.json();
    },

    /**
     * Run code without submitting for grading (test/debug mode)
     */
    async runCode(sourceCode: string, language: string) {
        const response = await fetchWithFallback('/compiler/compile', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ sourceCode, language })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to run code');
        }
        return response.json();
    },

    async usePowerUp(type: string, userId: string) {
        const response = await fetchWithFallback('/shop/powerups/use', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ type })
        });
        if (!response.ok) throw new Error('Failed to use power-up');
        return response.json();
    },

    async createClanAnnouncement(clanId: string, content: string, userId: string): Promise<ClanAnnouncement> {
        const response = await fetchWithFallback(`/clans/${clanId}/announcements`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ content })
        });
        if (!response.ok) throw new Error('Failed to create announcement');
        return response.json();
    },

    async deleteClanAnnouncement(clanId: string, announcementId: string, userId: string): Promise<{ message: string }> {
        const response = await fetchWithFallback(`/clans/${clanId}/announcements/${announcementId}`, {
            method: 'DELETE',
            headers: getHeaders(userId)
        });
        if (!response.ok) throw new Error('Failed to delete announcement');
        return response.json();
    },

    async pinClanAnnouncement(clanId: string, announcementId: string, userId: string): Promise<ClanAnnouncement> {
        const response = await fetchWithFallback(`/clans/${clanId}/announcements/${announcementId}/pin`, {
            method: 'PUT',
            headers: getHeaders(userId)
        });
        if (!response.ok) throw new Error('Failed to pin announcement');
        return response.json();
    },

    /** @deprecated Use submitCompilerAnswer instead */
    async completeDailyChallenge(userId: string) {
        const response = await fetchWithFallback('/daily-challenge/complete', {
            method: 'POST',
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to complete daily challenge');
        }
        return response.json();
    },

    // Daily Challenge Admin
    async getDailyChallengesAdmin(adminId: string) {
        const response = await fetchWithFallback('/daily-challenge/admin/all', {
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to fetch challenges');
        return response.json();
    },

    async createDailyChallenge(data: { date: string; compilerQuestionId: string; rewardCoins?: number; rewardXP?: number; rewardBadgeId?: string; rewardItemId?: string }, adminId: string) {
        const response = await fetchWithFallback('/daily-challenge/admin', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(data)
        });
        if (!response.ok) throw new Error('Failed to create daily challenge');
        return response.json();
    },

    async generateAiDailyChallenge(data: {
        date?: string;
        referenceQuizId?: string;
        language?: string;
        customTopic?: string;
        tierRewards?: {
            easy?: { coins?: number; xp?: number; giftLabel?: string };
            medium?: { coins?: number; xp?: number; giftLabel?: string };
            hard?: { coins?: number; xp?: number; giftLabel?: string };
        };
        saveDirectly?: boolean;
    }, adminId: string) {
        const response = await fetchWithFallback('/daily-challenge/admin/ai-generate', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to generate challenge with AI');
        }
        return response.json();
    },

    async updateDailyChallenge(id: string, data: { compilerQuestionId?: string; rewardCoins?: number; rewardXP?: number; rewardBadgeId?: string; rewardItemId?: string }, adminId: string) {
        const response = await fetchWithFallback(`/daily-challenge/admin/${id}`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(data)
        });
        if (!response.ok) throw new Error('Failed to update daily challenge');
        return response.json();
    },

    async deleteDailyChallenge(id: string, adminId: string) {
        const response = await fetchWithFallback(`/daily-challenge/admin/${id}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to delete daily challenge');
        return response.json();
    },

    // Compiler Question Admin CRUD
    async getCompilerQuestionsAdmin(adminId: string) {
        const response = await fetchWithFallback('/compiler-questions/admin', {
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to fetch compiler questions');
        return response.json();
    },

    async createCompilerQuestion(data: { title: string; description: string; referenceCode: string; language?: string; difficulty?: string; category?: string; hints?: string[]; rewardCoins?: number; rewardXP?: number }, adminId: string) {
        const response = await fetchWithFallback('/compiler-questions/admin', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(data)
        });
        if (!response.ok) throw new Error('Failed to create question');
        return response.json();
    },

    async bulkUploadCompilerQuestions(questions: Array<{ title: string; description: string; referenceCode: string; language?: string; difficulty?: string; category?: string }>, adminId: string) {
        const response = await fetchWithFallback('/compiler-questions/admin/bulk', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify({ questions })
        });
        if (!response.ok) throw new Error('Failed to bulk upload questions');
        return response.json();
    },

    async updateCompilerQuestion(id: string, updates: Partial<{ title: string; description: string; referenceCode: string; language: string; difficulty: string; category: string; hints: string[]; rewardCoins: number; rewardXP: number; isActive: boolean }>, adminId: string) {
        const response = await fetchWithFallback(`/compiler-questions/admin/${id}`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(updates)
        });
        if (!response.ok) throw new Error('Failed to update question');
        return response.json();
    },

    async deleteCompilerQuestion(id: string, adminId: string) {
        const response = await fetchWithFallback(`/compiler-questions/admin/${id}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to delete question');
        return response.json();
    },

    // Skill Tracks
    async getSkillTracks(subjectId?: string, includeHidden = false): Promise<SkillTrack[]> {
        const params = new URLSearchParams();
        if (subjectId) params.set('subjectId', subjectId);
        if (includeHidden) params.set('includeHidden', 'true');

        const url = `/skill-tracks${params.toString() ? `?${params.toString()}` : ''}`;
        const response = await fetchWithFallback(url);
        if (!response.ok) throw new Error('Failed to load skill tracks');
        return response.json();
    },

    async completeSkillModule(trackId: string, moduleId: string, userId: string) {
        const response = await fetchWithFallback(`/skill-tracks/${trackId}/complete`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ moduleId })
        });
        if (!response.ok) throw new Error('Failed to update skill track');
        return response.json();
    },

    /**
     * Complete a sub-module within a module.
     * @param trackId - The skill track ID
     * @param moduleId - The parent module ID
     * @param subModuleId - The sub-module ID to mark complete
     * @param userId - The user making the request
     */
    async completeSubModule(trackId: string, moduleId: string, subModuleId: string, userId: string) {
        const response = await fetchWithFallback(`/skill-tracks/${trackId}/modules/${moduleId}/submodules/complete`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ subModuleId })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to complete sub-module');
        }
        return response.json();
    },

    async createSkillTrack(track: SkillTrack, adminId: string) {
        const response = await fetchWithFallback('/skill-tracks', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(track)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to create skill track');
        }
        return response.json();
    },

    async updateSkillTrack(trackId: string, track: SkillTrack, adminId: string) {
        const response = await fetchWithFallback(`/skill-tracks/${trackId}`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(track)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to update skill track');
        }
        return response.json();
    },

    async deleteSkillTrack(trackId: string, adminId: string) {
        const response = await fetchWithFallback(`/skill-tracks/${trackId}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to delete skill track');
        return response.json();
    },

    // Tournaments
    async getTournaments(userId?: string): Promise<Tournament[]> {
        const response = await fetchWithFallback('/tournaments', {
            headers: userId ? getHeaders(userId) : undefined
        });
        if (!response.ok) throw new Error('Failed to load tournaments');
        return response.json();
    },

    async getTournament(id: string, userId?: string): Promise<Tournament> {
        const response = await fetchWithFallback(`/tournaments/${id}`, {
            headers: userId ? getHeaders(userId) : undefined
        });
        if (!response.ok) throw new Error('Failed to load tournament');
        return response.json();
    },

    async getTournamentHistory(): Promise<TournamentHistoryItem[]> {
        const response = await fetchWithFallback('/tournaments/history');
        if (!response.ok) throw new Error('Failed to load tournament history');
        return response.json();
    },

    async createTournament(data: Partial<Tournament>, adminId: string): Promise<Tournament> {
        const response = await fetchWithFallback('/tournaments', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(data)
        });
        if (!response.ok) throw new Error('Failed to create tournament');
        return response.json();
    },

    async updateTournament(id: string, data: Partial<Tournament>, adminId: string): Promise<Tournament> {
        const response = await fetchWithFallback(`/tournaments/${id}`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(data)
        });
        if (!response.ok) throw new Error('Failed to update tournament');
        return response.json();
    },

    async deleteTournament(id: string, adminId: string): Promise<{ message: string }> {
        const response = await fetchWithFallback(`/tournaments/${id}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to delete tournament');
        return response.json();
    },

    async requestJoinTournament(tournamentId: string, userId: string): Promise<{ message: string; status: string; participant: TournamentParticipant }> {
        const response = await fetchWithFallback(`/tournaments/${tournamentId}/request-join`, {
            method: 'POST',
            headers: getHeaders(userId)
        });
        if (!response.ok) throw new Error('Failed to submit join request');
        return response.json();
    },

    async joinTournament(tournamentId: string, userId: string) {
        return this.requestJoinTournament(tournamentId, userId);
    },

    async inviteToTournament(
        tournamentId: string,
        payload: { targetUserId?: string; targetUserIds?: string[]; inviteAll?: boolean; note?: string; sendEmail?: boolean }
    ): Promise<{ success: boolean; invitedCount: number | 'all'; emailedCount?: number; message: string }> {
        const response = await fetchWithFallback(`/tournaments/${encodeURIComponent(tournamentId)}/invite`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || 'Failed to send tournament invite');
        return data;
    },

    async manageTournamentRequest(tournamentId: string, payload: { userIds?: string[]; userId?: string; action: 'approve' | 'reject' | 'remove' }, adminId: string) {
        const response = await fetchWithFallback(`/tournaments/${tournamentId}/manage-request`, {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(payload)
        });
        if (!response.ok) throw new Error('Failed to process participant request');
        return response.json();
    },

    async revealTournamentResults(tournamentId: string, resultsRevealed: boolean, adminId: string) {
        const response = await fetchWithFallback(`/tournaments/${tournamentId}/reveal-results`, {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify({ resultsRevealed })
        });
        if (!response.ok) throw new Error('Failed to toggle tournament result reveal');
        return response.json();
    },

    async getTournamentLiveTakers(tournamentId: string, adminId: string): Promise<{ activeCount: number; submittedCount: number; liveTakers: TournamentLiveSession[]; recentSubmissions: TournamentLiveSession[] }> {
        const response = await fetchWithFallback(`/tournaments/${tournamentId}/live`, {
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to load live tournament takers');
        return response.json();
    },

    async sendTournamentHeartbeat(tournamentId: string, payload: { currentQuestion: number; totalQuestions: number; score?: number; answersCount?: number; status?: string; timeElapsed?: number }, userId: string) {
        try {
            await fetchWithFallback(`/tournaments/${tournamentId}/live-heartbeat`, {
                method: 'POST',
                headers: getHeaders(userId),
                body: JSON.stringify(payload)
            });
        } catch (err) {
            console.warn('Tournament heartbeat failed:', err);
        }
    },

    async getTournamentLeaderboard(tournamentId: string, userId?: string): Promise<TournamentLeaderboardResponse> {
        const response = await fetchWithFallback(`/tournaments/${tournamentId}/leaderboard`, {
            headers: userId ? getHeaders(userId) : undefined
        });
        if (!response.ok) throw new Error('Failed to load tournament leaderboard');
        return response.json();
    },

    async getTournamentAttempts(tournamentId: string, adminId: string) {
        const response = await fetchWithFallback(`/tournaments/${tournamentId}/attempts`, {
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to load tournament attempts');
        return response.json();
    },

    async getTournamentAttemptReview(tournamentId: string, attemptId: string, userId: string): Promise<TeacherReviewData> {
        const response = await fetchWithFallback(`/tournaments/${tournamentId}/review/${attemptId}`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) throw new Error('Failed to load teacher attempt review');
        return response.json();
    },

    // Analytics
    async getAnalyticsSummary(userId: string) {
        try {
            const response = await fetchWithFallback('/analytics/summary', {
                headers: getHeaders(userId)
            });
            if (!response.ok) {
                return { totalAttempts: 0, avgScore: 0, categoryStats: [], strengths: [], weakAreas: [], recentAttempts: [], wrongAnswers: [], weakTopics: [] };
            }
            return await response.json();
        } catch {
            return { totalAttempts: 0, avgScore: 0, categoryStats: [], strengths: [], weakAreas: [], recentAttempts: [], wrongAnswers: [], weakTopics: [] };
        }
    },

    async getAiMistakeAnalysis(userId: string) {
        const response = await fetchWithFallback('/analytics/ai-analysis', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ userId })
        });
        if (!response.ok) {
            throw new Error('Failed to generate AI mistake analysis');
        }
        return response.json();
    },

    // Badge Tree System
    // Badge Nodes
    async getBadgeNodes() {
        const response = await fetchWithFallback('/badge-nodes');
        if (!response.ok) throw new Error('Failed to load badge nodes');
        return response.json();
    },

    async getBadgeNode(badgeId: string) {
        const response = await fetchWithFallback(`/badge-nodes/${badgeId}`);
        if (!response.ok) throw new Error('Failed to load badge node');
        return response.json();
    },

    async createBadgeNode(badgeData: Partial<BadgeNode>, adminId: string) {
        const response = await fetchWithFallback('/badge-nodes', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(badgeData)
        });
        if (!response.ok) throw new Error('Failed to create badge node');
        return response.json();
    },

    async updateBadgeNode(badgeId: string, updates: Partial<BadgeNode>, adminId: string) {
        const response = await fetchWithFallback(`/badge-nodes/${badgeId}`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(updates)
        });
        if (!response.ok) throw new Error('Failed to update badge node');
        return response.json();
    },

    async deleteBadgeNode(badgeId: string, adminId: string) {
        const response = await fetchWithFallback(`/badge-nodes/${badgeId}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to delete badge node');
        return response.json();
    },

    async checkBadgeUnlock(userId: string, badgeId: string) {
        const response = await fetchWithFallback(`/badge-nodes/check/${userId}/${badgeId}`);
        if (!response.ok) throw new Error('Failed to check badge unlock');
        return response.json();
    },

    async manuallyUnlockBadge(userId: string, badgeId: string, adminId: string) {
        const response = await fetchWithFallback(`/badge-nodes/unlock/${userId}/${badgeId}`, {
            method: 'POST',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to unlock badge');
        return response.json();
    },

    // Badge Trees
    async getBadgeTrees(filters?: { type?: string; isActive?: boolean }) {
        const params = new URLSearchParams();
        if (filters?.type) params.append('type', filters.type);
        if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));

        const url = params.toString() ? `/badge-trees?${params}` : `/badge-trees`;
        const response = await fetchWithFallback(url);
        if (!response.ok) throw new Error('Failed to load badge trees');
        return response.json();
    },

    async getBadgeTree(treeId: string) {
        const response = await fetchWithFallback(`/badge-trees/${treeId}`);
        if (!response.ok) throw new Error('Failed to load badge tree');
        return response.json();
    },

    async createBadgeTree(treeData: Partial<BadgeTree>, adminId: string) {
        const response = await fetchWithFallback('/badge-trees', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(treeData)
        });
        if (!response.ok) throw new Error('Failed to create badge tree');
        return response.json();
    },

    async updateBadgeTree(treeId: string, updates: Partial<BadgeTree>, adminId: string) {
        const response = await fetchWithFallback(`/badge-trees/${treeId}`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(updates)
        });
        if (!response.ok) throw new Error('Failed to update badge tree');
        return response.json();
    },

    async deleteBadgeTree(treeId: string, adminId: string) {
        const response = await fetchWithFallback(`/badge-trees/${treeId}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to delete badge tree');
        return response.json();
    },

    async addNodeToTree(treeId: string, nodeData: Partial<BadgeTreeNode>, adminId: string) {
        const response = await fetchWithFallback(`/badge-trees/${treeId}/nodes`, {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(nodeData)
        });
        if (!response.ok) throw new Error('Failed to add node to tree');
        return response.json();
    },

    async updateNodeInTree(treeId: string, badgeId: string, updates: Partial<BadgeTreeNode>, adminId: string) {
        const response = await fetchWithFallback(`/badge-trees/${treeId}/nodes/${badgeId}`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(updates)
        });
        if (!response.ok) throw new Error('Failed to update node');
        return response.json();
    },

    async removeNodeFromTree(treeId: string, badgeId: string, adminId: string) {
        const response = await fetchWithFallback(`/badge-trees/${treeId}/nodes/${badgeId}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to remove node from tree');
        return response.json();
    },

    async getUserBadgeProgress(userId: string) {
        const response = await fetchWithFallback(`/badge-trees/progress/${userId}`);
        if (!response.ok) throw new Error('Failed to load badge progress');
        return response.json();
    },

    async getUserTreeProgress(userId: string, treeId: string) {
        const response = await fetchWithFallback(`/badge-trees/progress/${userId}/${treeId}`);
        if (!response.ok) throw new Error('Failed to load tree progress');
        return response.json();
    },

    // AI Studio & Material Management
    async uploadMaterial(subjectId: string, file: File, type: 'lesson' | 'exam_raw', adminId: string) {
        const formData = new FormData();
        formData.append('subjectId', subjectId);
        formData.append('file', file);
        formData.append('type', type);

        const response = await fetchWithFallback('/ai-studio/upload', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${getStoredToken()}`,
                'x-user-id': adminId // Legacy
            },
            body: formData
        });
        if (!response.ok) throw new Error('Failed to upload material');
        return response.json();
    },

    async processMaterial(subjectId: string, materialId: string, adminId: string) {
        const response = await fetchWithFallback('/ai-studio/process', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify({ subjectId, materialId })
        });
        if (!response.ok) throw new Error('Failed to process material');
        return response.json();
    },

    async deleteMaterial(subjectId: string, materialId: string, adminId: string) {
        const response = await fetchWithFallback(`/ai-studio/material/${subjectId}/${materialId}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to delete material');
        return response.json();
    },

    async generateQuizFromMaterials(data: { subjectId: string; materialIds: string[]; questionCount: number; difficulty: string }, adminId: string) {
        const response = await fetchWithFallback('/ai-studio/generate', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(data)
        });
        if (!response.ok) throw new Error('Failed to generate quiz');
        return response.json();
    },

    // Classes

    async createClan(
        data: { name: string; tag: string; description: string; isPublic: boolean; logo?: ClanLogo; trackId?: string; teacherId?: string; studentIds?: string[] },
        userId: string
    ) {
        const response = await fetchWithFallback('/classes/create', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to create class');
        }
        invalidateClanClientCache();
        return response.json();
    },

    async adminGetAllClasses(adminId: string) {
        const response = await fetchWithFallback('/classes/admin/all', {
            headers: getHeaders(adminId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to load classes');
        }
        return response.json();
    },

    async adminAssignClass(
        clanId: string,
        data: { teacherId?: string; studentIds?: string[]; trackId?: string | null; name?: string; description?: string; isPublic?: boolean; logo?: ClanLogo },
        adminId: string
    ) {
        const response = await fetchWithFallback(`/classes/admin/${clanId}/assign`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to update class assignments');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async adminDeleteClass(clanId: string, adminId: string) {
        const response = await fetchWithFallback(`/classes/admin/${clanId}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to delete class');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async getMyClasses(userId: string): Promise<ClassSummary[]> {
        const response = await fetchWithFallback('/clans/my', {
            headers: getHeaders(userId)
        });
        if (!response.ok) throw new Error('Failed to load classes');
        return response.json();
    },

    async getClassByInviteCode(inviteCode: string, userId?: string): Promise<ClassInvitePreview> {
        const response = await fetchWithFallback(`/clans/invite/${encodeURIComponent(inviteCode)}`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Invalid or expired invite link');
        }
        return response.json();
    },

    async joinClassByInvite(inviteCode: string, userId: string) {
        const response = await fetchWithFallback('/clans/join-by-invite', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ inviteCode })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to join class');
        }
        invalidateClanClientCache();
        return response.json();
    },

    async regenerateInviteCode(clanId: string, userId: string): Promise<{ inviteCode: string }> {
        const response = await fetchWithFallback(`/clans/${clanId}/regenerate-invite`, {
            method: 'POST',
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to regenerate invite link');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async setClassTrack(clanId: string, trackId: string | null, userId: string) {
        const response = await fetchWithFallback(`/clans/${clanId}/track`, {
            method: 'PUT',
            headers: getHeaders(userId),
            body: JSON.stringify({ trackId })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to assign track');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async toggleClassSession(
        clanId: string,
        moduleId: string,
        payload: { completed?: boolean; note?: string; notifyStudents?: boolean },
        userId: string
    ) {
        const response = await fetchWithFallback(`/clans/${clanId}/sessions/${encodeURIComponent(moduleId)}/complete`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify(payload)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to update session status');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async getClassHomeworkStatus(clanId: string, userId: string): Promise<ClassHomeworkStatusResponse> {
        const response = await fetchWithFallback(`/clans/${clanId}/homework-status`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to load homework status');
        }
        return response.json();
    },

    async sendHomeworkAlert(
        clanId: string,
        payload: { moduleId: string; quizId?: string; targetUserIds?: string[]; message?: string },
        userId: string
    ) {
        const response = await fetchWithFallback(`/clans/${clanId}/homework-alert`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify(payload)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to send homework alert');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async getClassAnalyticsAndLogs(clanId: string, userId: string): Promise<ClassAnalyticsResponse> {
        const response = await fetchWithFallback(`/clans/${clanId}/analytics`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to load class analytics');
        }
        return response.json();
    },

    async generateQuestionsFromSlides(
        clanId: string,
        payload: {
            presentationId?: string;
            slidesPayload?: unknown;
            slideText?: string;
            count?: number;
            difficulty?: 'beginner' | 'intermediate' | 'advanced' | 'mixed';
            questionTypes?: Array<'multiple-choice' | 'text'>;
            focusTopics?: string;
            pedagogyMode?: 'balanced_bloom' | 'concept_check' | 'code_debugging' | 'exam_rigor';
            language?: 'en' | 'ar' | 'bilingual';
        },
        userId: string
    ): Promise<GenerateQuestionsFromSlidesResponse> {
        const response = await fetchWithFallback(`/clans/${clanId}/ai/generate-questions`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify(payload)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to generate questions from slides');
        }
        return response.json();
    },

    async publishGeneratedQuizToClass(
        clanId: string,
        payload: {
            title: string;
            description?: string;
            category?: string;
            difficulty?: string;
            timeLimit?: number;
            passingScore?: number;
            xpReward?: number;
            coinsReward?: number;
            moduleId?: string;
            attachAsHomework?: boolean;
            questions: GeneratedSlideQuestion[];
        },
        userId: string
    ): Promise<{ success: boolean; quiz: Quiz; attachedToSession: boolean; message: string }> {
        const response = await fetchWithFallback(`/clans/${clanId}/ai/publish-quiz`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify(payload)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to publish quiz');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async runTeacherAiToolkit(
        clanId: string,
        payload: {
            mode: 'class_coach' | 'lesson_plan' | 'homework_rubric';
            presentationId?: string;
            slidesPayload?: unknown;
            slideText?: string;
            customGoal?: string;
            studentSummaries?: unknown[];
            weakTopics?: unknown[];
        },
        userId: string
    ): Promise<TeacherAiToolkitResponse> {
        const response = await fetchWithFallback(`/clans/${clanId}/ai/toolkit`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify(payload)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to run Teacher AI tool');
        }
        return response.json();
    },

    // Motion Presentations
    async getPresentations(params: { trackId?: string; moduleId?: string; clanId?: string }, userId: string): Promise<MotionPresentation[]> {
        const q = new URLSearchParams();
        if (params.trackId) q.set('trackId', params.trackId);
        if (params.moduleId) q.set('moduleId', params.moduleId);
        if (params.clanId) q.set('clanId', params.clanId);
        const response = await fetchWithFallback(`/presentations?${q.toString()}`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) throw new Error('Failed to fetch presentations');
        return response.json();
    },

    async getPresentation(presentationId: string, userId: string): Promise<MotionPresentation> {
        const response = await fetchWithFallback(`/presentations/${encodeURIComponent(presentationId)}`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) throw new Error('Failed to fetch presentation');
        return response.json();
    },

    async savePresentation(data: MotionPresentation, userId: string): Promise<MotionPresentation> {
        const response = await fetchWithFallback('/presentations', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to save presentation');
        }
        return response.json();
    },

    async deletePresentation(presentationId: string, userId: string): Promise<void> {
        const response = await fetchWithFallback(`/presentations/${encodeURIComponent(presentationId)}`, {
            method: 'DELETE',
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to delete presentation');
        }
    },

    async assignPresentation(
        presentationId: string,
        data: { trackId?: string | null; moduleId?: string | null; moduleIds?: string[]; clanId?: string | null },
        userId: string
    ): Promise<MotionPresentation> {
        const response = await fetchWithFallback(`/presentations/${encodeURIComponent(presentationId)}/assign`, {
            method: 'PATCH',
            headers: getHeaders(userId),
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to assign presentation');
        }
        return response.json();
    },

    async getSamplePresentationJson(): Promise<MotionPresentation> {
        const response = await fetchWithFallback('/presentations/sample-json');
        if (!response.ok) throw new Error('Failed to fetch sample presentation JSON');
        return response.json();
    },

    async convertSlidesToMotion(
        payload: {
            file?: File | null;
            title: string;
            rawText?: string;
            rawPayload?: string;
            subjectId?: string;
            materialId?: string;
            theme?: string;
            slideCount?: number;
            checkupCount?: number;
        },
        userId: string
    ): Promise<{ success: boolean; sourceFormat: string; usedAi: boolean; presentation: MotionPresentation; xml: string }> {
        const token = getStoredToken();
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        if (userId) headers['x-user-id'] = userId;

        if (payload.file) {
            const formData = new FormData();
            formData.append('file', payload.file);
            formData.append('title', payload.title);
            if (payload.theme) formData.append('theme', payload.theme);
            if (payload.slideCount) formData.append('slideCount', String(payload.slideCount));
            if (payload.checkupCount !== undefined) formData.append('checkupCount', String(payload.checkupCount));

            const response = await fetchWithFallback('/presentations/convert', {
                method: 'POST',
                headers,
                body: formData
            });
            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                throw new Error(error.message || 'Failed to convert slide file');
            }
            return response.json();
        }

        const response = await fetchWithFallback('/presentations/convert', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify(payload)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to convert slides');
        }
        return response.json();
    },

    async getClan(clanId: string, userId: string, forceRefresh = false, options?: { signal?: AbortSignal }): Promise<Clan> {
        const cacheKey = `clan_${clanId}`;
        if (!forceRefresh) {
            const cached = getCachedClanData<Clan>(cacheKey);
            if (cached) return cached;
        }
        const response = await fetchWithFallback(`/clans/${clanId}`, {
            headers: getHeaders(userId),
            signal: options?.signal
        });
        if (!response.ok) throw new Error('Failed to fetch clan');
        const data = await response.json();
        setCachedClanData(cacheKey, data);
        return data;
    },

    async searchClans(query: string, userId: string, forceRefresh = false): Promise<Clan[]> {
        const cacheKey = `clan_search_${query.toLowerCase()}`;
        if (!forceRefresh) {
            const cached = getCachedClanData<Clan[]>(cacheKey);
            if (cached) return cached;
        }
        const response = await fetchWithFallback(`/clans/search?query=${encodeURIComponent(query)}`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) throw new Error('Failed to search clans');
        const data = await response.json();
        setCachedClanData(cacheKey, data);
        return data;
    },

    async joinClan(clanId: string, userId: string) {
        const response = await fetchWithFallback('/clans/join', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ clanId })
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to join clan');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async leaveClan(userId: string) {
        const response = await fetchWithFallback('/clans/leave', {
            method: 'POST',
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to leave clan');
        }
        invalidateClanClientCache();
        return response.json();
    },

    async getClanLeaderboard<T = ClanLeaderboardEntry[]>(forceRefresh = false): Promise<T> {
        const cacheKey = 'clan_leaderboard';
        if (!forceRefresh) {
            const cached = getCachedClanData<T>(cacheKey);
            if (cached) return cached;
        }
        const response = await fetchWithFallback('/clans/leaderboard');
        if (!response.ok) throw new Error('Failed to fetch clan leaderboard');
        const data = await response.json();
        setCachedClanData(cacheKey, data);
        return data as T;
    },

    async getLeaderboard(): Promise<UserData[]> {
        const response = await fetchWithFallback('/users/leaderboard');
        if (!response.ok) throw new Error('Failed to fetch leaderboard');
        return response.json();
    },

    async updateClan(clanId: string, updates: Partial<Clan>, userId: string) {
        const response = await fetchWithFallback(`/clans/${clanId}`, {
            method: 'PUT',
            headers: getHeaders(userId),
            body: JSON.stringify(updates)
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to update clan');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async inviteToClan(clanId: string, targetUserId: string, userId: string) {
        const response = await fetchWithFallback('/clans/invite', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ clanId, targetUserId })
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to send invite');
        }
        return response.json();
    },

    async respondToClanInvite(clanId: string, accept: boolean, userId: string) {
        const response = await fetchWithFallback('/clans/respond-invite', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ clanId, accept })
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to respond to invite');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async handleJoinRequest(clanId: string, targetUserId: string, accept: boolean, userId: string) {
        const response = await fetchWithFallback('/clans/join-request', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ clanId, targetUserId, accept })
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to handle request');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async kickMember(clanId: string, targetUserId: string, userId: string) {
        const response = await fetchWithFallback('/clans/kick', {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ clanId, targetUserId })
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to kick member');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async updateMemberRole(clanId: string, targetUserId: string, newRole: 'elder' | 'member', userId: string) {
        const response = await fetchWithFallback('/clans/role', {
            method: 'PUT',
            headers: getHeaders(userId),
            body: JSON.stringify({ clanId, targetUserId, newRole })
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to update role');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async getClanMessages(clanId: string, userId: string): Promise<ClanChatMessage[]> {
        const response = await fetchWithFallback(`/clans/${clanId}/messages`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) throw new Error('Failed to fetch clan chat messages');
        return response.json();
    },

    async sendClanMessage(clanId: string, content: string, userId: string): Promise<ClanChatMessage> {
        const response = await fetchWithFallback(`/clans/${clanId}/messages`, {
            method: 'POST',
            headers: getHeaders(userId),
            body: JSON.stringify({ content })
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to send clan message');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async editClanMessage(clanId: string, messageId: string, content: string, userId: string): Promise<ClanChatMessage> {
        const response = await fetchWithFallback(`/clans/${clanId}/messages/${messageId}`, {
            method: 'PUT',
            headers: getHeaders(userId),
            body: JSON.stringify({ content })
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to edit clan message');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    async deleteClanMessage(clanId: string, messageId: string, userId: string): Promise<{ messageId: string }> {
        const response = await fetchWithFallback(`/clans/${clanId}/messages/${messageId}`, {
            method: 'DELETE',
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to delete clan message');
        }
        invalidateClanClientCache(clanId);
        return response.json();
    },

    invalidateClanCache(clanId?: string) {
        invalidateClanClientCache(clanId);
    },

    async compileCode(sourceCode: string, language: string) {
        const response = await fetchWithFallback('/compile', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ sourceCode, language }),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Compilation failed');
        }
        return response.json();
    },

    // AI Quiz Generation
    async generateAiQuiz(data: FormData | {
        material: string;
        difficulty: string;
        questionCount: number;
        questionType: string;
        styleExamples?: string;
        mode?: 'generate' | 'extract';
    }, adminId: string) {
        const isFormData = data instanceof FormData;
        const headers = getHeaders(adminId);
        if (isFormData) {
            // Let the browser set Content-Type for FormData
            delete headers['Content-Type'];
        }

        const response = await fetchWithFallback('/ai/generate', {
            method: 'POST',
            headers: headers,
            body: isFormData ? (data as FormData) : JSON.stringify(data),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to generate quiz');
        }
        return response.json();
    },

    // Subjects
    async getSubjects() {
        const response = await fetchWithFallback('/subjects', {
            headers: getHeaders()
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.message || `Failed to fetch subjects (${response.status})`);
        }
        const json = await response.json();
        return json.data || [];
    },

    async getAllSubjects(adminId: string) {
        const headers = getHeaders(adminId);
        // Guard: Prevent calls if no auth token
        if (!headers.Authorization || headers.Authorization === 'Bearer null') {
            console.warn('[API] getAllSubjects called without valid auth token');
            throw new Error('Please log in again to access this feature');
        }

        const response = await fetchWithFallback('/subjects', { headers });
        if (!response.ok) {
            if (response.status === 401) {
                throw new Error('Session expired. Please log in again.');
            }
            if (response.status === 403) {
                throw new Error('You do not have permission to view subjects.');
            }
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.message || `Failed to fetch subjects (${response.status})`);
        }
        const json = await response.json();
        return json.data || [];
    },

    async createSubject(data: FormData, adminId: string) {
        const headers = getHeaders(adminId);
        delete headers['Content-Type']; // Allow browser to set boundary

        const response = await fetchWithFallback('/subjects', {
            method: 'POST',
            headers: headers,
            body: data
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to create subject');
        }
        return response.json();
    },

    async deleteSubject(id: string, adminId: string) {
        const response = await fetchWithFallback(`/subjects/${id}`, {
            method: 'DELETE',
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to delete subject');
        return response.json();
    },

    async updateSubject(id: string, data: FormData, adminId: string) {
        const headers = getHeaders(adminId);
        delete headers['Content-Type']; // Allow browser to set boundary

        const response = await fetchWithFallback(`/subjects/${id}`, {
            method: 'PUT',
            headers: headers,
            body: data
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to update subject');
        }
        return response.json();
    },

    // Export Roadmap(s) and Quizzes as ZIP
    async exportRoadmapBundle(adminId: string, subjectId?: string): Promise<{ blob: Blob; filename: string }> {
        const headers = getHeaders(adminId);
        const url = `/subjects/export-bundle${subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : ''}`;
        const response = await fetchWithFallback(url, {
            headers
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to export roadmap bundle');
        }

        const disposition = response.headers.get('Content-Disposition') || '';
        const match = disposition.match(/filename="?([^";]+)"?/i);
        const filename = match ? match[1] : (subjectId ? `road-bundle-${subjectId}.zip` : 'all-roads-bundle.zip');

        const blob = await response.blob();
        return { blob, filename };
    },

    // Import Roadmap(s) and Quizzes from ZIP or JSON package
    async importRoadmapBundle(file: File, replaceExisting: boolean, adminId: string): Promise<{
        success: boolean;
        message: string;
        stats: {
            subjectsCreated: number;
            subjectsUpdated: number;
            tracksCreated: number;
            tracksUpdated: number;
            quizzesCreated: number;
            quizzesUpdated: number;
            errors: string[];
        };
    }> {
        const headers = getHeaders(adminId);
        delete headers['Content-Type']; // Let browser set multipart boundary

        const formData = new FormData();
        formData.append('bundleFile', file);
        formData.append('replaceExisting', String(replaceExisting));

        const response = await fetchWithFallback('/subjects/import-bundle', {
            method: 'POST',
            headers,
            body: formData
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to import roadmap bundle');
        }

        return response.json();
    },

    async generateQuizFromSubject(data: {
        subjectIds: string | string[];
        filters?: Record<string, string[]>;
        questionCount: number;
        difficulty: string;
        mode?: 'generate' | 'extract';
        useOldQuestions?: boolean;
        includeNewQuestions?: boolean;
    }, adminId: string) {
        const response = await fetchWithFallback('/subjects/generate-quiz', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to generate quiz');
        }
        return response.json();
    },

    // Admin Roadmap Management
    async getUserRoadmapProgress(userId: string, trackId: string, adminId: string) {
        const response = await fetchWithFallback(`/users/${userId}/roadmap/${trackId}/progress`, {
            headers: getHeaders(adminId)
        });
        if (!response.ok) throw new Error('Failed to load user progress');
        return response.json();
    },

    async updateUserRoadmapProgress(userId: string, trackId: string, progress: { completedModules?: string[], unlockedModules?: string[] }, adminId: string) {
        const response = await fetchWithFallback(`/users/${userId}/roadmap/${trackId}/progress`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify(progress)
        });
        if (!response.ok) throw new Error('Failed to update user progress');
        return response.json();
    },

    // Track Access & Requests
    async selectInitialTrack(subjectId: string): Promise<{ success: boolean; message: string; user: Partial<UserData> }> {
        const response = await fetchWithFallback('/track-requests/select-initial', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ subjectId })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to select track');
        }
        return response.json();
    },

    async requestTrackAccess(subjectId: string, reason?: string): Promise<{ success: boolean; message: string; request: TrackRequest }> {
        const response = await fetchWithFallback('/track-requests', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ subjectId, reason })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to submit track request');
        }
        return response.json();
    },

    async getMyTrackRequests(): Promise<{ success: boolean; requests: TrackRequest[] }> {
        const response = await fetchWithFallback('/track-requests/my-requests', {
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch my track requests');
        }
        return response.json();
    },

    async getTrackRequests(status?: string, adminId?: string): Promise<{ success: boolean; requests: TrackRequest[] }> {
        const url = status ? `/track-requests?status=${encodeURIComponent(status)}` : '/track-requests';
        const response = await fetchWithFallback(url, {
            headers: getHeaders(adminId)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch track requests');
        }
        return response.json();
    },

    async approveTrackRequest(requestId: string, adminId?: string, adminNote?: string): Promise<{ success: boolean; message: string; request: TrackRequest }> {
        const response = await fetchWithFallback(`/track-requests/${encodeURIComponent(requestId)}/approve`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify({ adminNote })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to approve track request');
        }
        return response.json();
    },

    async rejectTrackRequest(requestId: string, adminId?: string, adminNote?: string): Promise<{ success: boolean; message: string; request: TrackRequest }> {
        const response = await fetchWithFallback(`/track-requests/${encodeURIComponent(requestId)}/reject`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify({ adminNote })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to reject track request');
        }
        return response.json();
    },

    async reRequestTrackAccess(requestIdOrSubjectId: string, reason: string, reRequestNote: string): Promise<{ success: boolean; message: string; request: TrackRequest }> {
        const response = await fetchWithFallback(`/track-requests/${encodeURIComponent(requestIdOrSubjectId)}/re-request`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ reason, reRequestNote })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to re-submit track request');
        }
        return response.json();
    },

    async updateUserUnlockedTracks(userId: string, unlockedTracks: string[], primaryTrackId?: string, adminId?: string): Promise<{ success: boolean; message: string; user: Partial<UserData> }> {
        const response = await fetchWithFallback(`/track-requests/users/${encodeURIComponent(userId)}/tracks`, {
            method: 'PUT',
            headers: getHeaders(adminId),
            body: JSON.stringify({ unlockedTracks, primaryTrackId })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to update unlocked tracks');
        }
        return response.json();
    },

    // Notifications API
    async getNotifications(limit?: number): Promise<{ success: boolean; notifications: AppNotification[] }> {
        const token = getStoredToken();
        if (!token) {
            return { success: true, notifications: [] };
        }
        const url = limit ? `/notifications?limit=${limit}` : '/notifications';
        const response = await fetchWithFallback(url, {
            headers: getHeaders()
        });
        if (!response.ok) {
            if (response.status === 401) {
                return { success: true, notifications: [] };
            }
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch notifications');
        }
        return response.json();
    },

    async getUnreadNotificationCount(): Promise<{ success: boolean; count: number }> {
        const token = getStoredToken();
        if (!token) {
            return { success: true, count: 0 };
        }
        const response = await fetchWithFallback('/notifications/unread-count', {
            headers: getHeaders()
        });
        if (!response.ok) {
            return { success: true, count: 0 };
        }
        return response.json();
    },

    async markNotificationRead(notificationId: string): Promise<{ success: boolean }> {
        const response = await fetchWithFallback(`/notifications/${encodeURIComponent(notificationId)}/read`, {
            method: 'PUT',
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to mark notification as read');
        }
        return response.json();
    },

    async markAllNotificationsRead(): Promise<{ success: boolean }> {
        const response = await fetchWithFallback('/notifications/read-all', {
            method: 'PUT',
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to mark all notifications as read');
        }
        return response.json();
    },

    async deleteNotification(notificationId: string): Promise<{ success: boolean }> {
        const response = await fetchWithFallback(`/notifications/${encodeURIComponent(notificationId)}`, {
            method: 'DELETE',
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to delete notification');
        }
        return response.json();
    },

    // Question Analytics API
    async getQuestionAnalytics(quizId?: string, minAttempts?: number): Promise<QuestionAnalyticsResponse> {
        let url = '/analytics/questions';
        const params = new URLSearchParams();
        if (quizId) params.append('quizId', quizId);
        if (minAttempts) params.append('minAttempts', String(minAttempts));
        const queryString = params.toString();
        if (queryString) url += `?${queryString}`;

        const response = await fetchWithFallback(url, {
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch question analytics');
        }
        return response.json();
    },

    // Detailed Student Attempt Details API (Wrong vs Right answers)
    async getAttemptDetails(attemptId: string): Promise<{ success: boolean; attempt: DetailedAttemptData }> {
        const response = await fetchWithFallback(`/attempts/${encodeURIComponent(attemptId)}/details`, {
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch attempt details');
        }
        return response.json();
    },

    // Cohort & Group Performance Analytics API
    async getCohortAnalytics(): Promise<CohortAnalyticsResponse> {
        const response = await fetchWithFallback('/analytics/cohorts', {
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch cohort analytics');
        }
        return response.json();
    },

    // Real-Time Live Proctoring & Exam Telemetry API
    async getLiveProctoringData(): Promise<LiveProctoringResponse> {
        const response = await fetchWithFallback('/analytics/live-proctoring', {
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch live proctoring data');
        }
        return response.json();
    },

    // Socratic AI Study Coach Hint
    async getAICoachHint(data: {
        question: string;
        options?: string[];
        studentAnswer?: string;
        category?: string;
        clueLevel?: number;
        previousHints?: string[];
        targetLang?: string;
        targetLangName?: string;
        correctAnswer?: unknown;
    }): Promise<{ success: boolean; hint: string; clueLevel?: number }> {
        const response = await fetchWithFallback('/ai/coach-hint', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch AI coach hint');
        }
        return response.json();
    },

    // Question & Content Translation API
    async translateQuestionContent(data: { question: string; options?: string[]; explanation?: string; targetLang: string; targetLangName?: string }): Promise<{ success: boolean; data: { question: string; options: string[]; explanation: string } }> {
        const response = await fetchWithFallback('/ai/translate', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to translate content');
        }
        return response.json();
    },

    // Live AI Open-Ended / Code Answer Review (falls back cleanly to Admin Review queue on failure)
    async reviewAnswerWithAI(data: {
        question: string;
        studentAnswer: string;
        correctAnswer?: unknown;
        referenceCode?: string;
        explanation?: string;
        type?: 'text' | 'compiler' | string;
        codeLanguage?: string;
        points?: number;
        language?: string;
    }): Promise<{
        success: boolean;
        aiSuccess: boolean;
        fallbackToAdmin?: boolean;
        isCorrect?: boolean;
        percentage?: number;
        awardedPoints?: number;
        feedback?: string;
        message?: string;
    }> {
        try {
            const response = await fetchWithFallback('/ai/review-answer', {
                method: 'POST',
                headers: getHeaders(),
                body: JSON.stringify(data)
            });
            const json = await response.json().catch(() => null);
            if (!response.ok || !json) {
                return { success: false, aiSuccess: false, fallbackToAdmin: true };
            }
            return json;
        } catch {
            return { success: false, aiSuccess: false, fallbackToAdmin: true };
        }
    },

    // Daily Login Streak Claim & Status
    async claimDailyStreak(): Promise<{ success: boolean; message: string; streak: number; currentDay: number; rewards: { coins?: number; xp?: number; powerUp?: string | null }; user: Partial<UserData> }> {
        const response = await fetchWithFallback('/streak/claim', {
            method: 'POST',
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to claim streak reward');
        }
        return response.json();
    },

    async getStreakStatus(): Promise<{ success: boolean; streak: number; currentDay: number; isClaimedToday: boolean; lastStreakClaimDate?: string | null }> {
        const response = await fetchWithFallback('/streak/status', {
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch streak status');
        }
        return response.json();
    },

    // Daily AI Motivational Quote API
    async getDailyQuote(force = false): Promise<{ success: boolean; data: { quote: string; author: string; topic: string; date: string; isAI: boolean }; cached?: boolean }> {
        const response = await fetchWithFallback(`/ai/daily-quote${force ? '?force=true' : ''}`, {
            headers: getHeaders()
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Failed to fetch daily quote');
        }
        return response.json();
    },

    // Support Desk Ticket API
    async submitSupportTicket(data: {
        email: string;
        name?: string;
        subject: string;
        message: string;
        category?: string;
    }): Promise<{ success: boolean; message: string; ticketId?: string; previewUrl?: string }> {
        const response = await fetchWithFallback('/support', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        if (!response.ok) {
            let errorMsg = 'Failed to submit support ticket';
            try {
                const err = await response.json();
                errorMsg = err.message || errorMsg;
            } catch {
                // Ignore parse errors
            }
            throw new Error(errorMsg);
        }
        return response.json();
    },

    async getMySupportTickets(): Promise<{ success: boolean; tickets: SupportTicket[] }> {
        const response = await fetchWithFallback('/support/my-tickets', {
            headers: getHeaders()
        });
        if (!response.ok) {
            throw new Error('Failed to fetch support tickets');
        }
        return response.json();
    },

    // Weekly Challenges & Learning Tracks Newsletter
    async getNewsletterStatus(email?: string, userId?: string): Promise<{ subscribed: boolean; email?: string; subscribedAt?: string }> {
        const query = email ? `?email=${encodeURIComponent(email)}` : '';
        const response = await fetchWithFallback(`/newsletter/status${query}`, {
            headers: getHeaders(userId)
        });
        if (!response.ok) {
            return { subscribed: false };
        }
        return response.json();
    },

    async subscribeNewsletter(email: string, name?: string): Promise<{ success: boolean; message: string; alreadySubscribed?: boolean }> {
        const response = await fetchWithFallback('/newsletter/subscribe', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ email, name })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to subscribe to weekly challenges updates.');
        }
        return data;
    },

    async unsubscribeNewsletter(email: string, token?: string): Promise<{ success: boolean; message: string }> {
        const response = await fetchWithFallback('/newsletter/unsubscribe', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ email, token })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to unsubscribe.');
        }
        return data;
    },

    async getNewsletterSubscribers(adminId: string): Promise<{ success: boolean; total: number; active: number; subscribers: unknown[] }> {
        const response = await fetchWithFallback('/newsletter/subscribers', {
            headers: getHeaders(adminId)
        });
        if (!response.ok) {
            throw new Error('Failed to fetch newsletter subscribers');
        }
        return response.json();
    },

    async broadcastChallengeDrop(data: {
        challengeTitle: string;
        challengeDescription?: string;
        trackCategory?: string;
        challengeUrl?: string;
    }, adminId: string): Promise<{ success: boolean; message: string; sentCount: number }> {
        const response = await fetchWithFallback('/newsletter/broadcast', {
            method: 'POST',
            headers: getHeaders(adminId),
            body: JSON.stringify(data)
        });
        const resData = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(resData.message || 'Failed to broadcast challenge notification.');
        }
        return resData;
    },

    // ============== LIVE CLASSROOM ARENA API ==============
    async listActiveClassroomRooms(): Promise<{ rooms: ClassroomLobbySummary[] }> {
        const response = await fetchWithFallback('/classroom/active');
        const data = await response.json().catch(() => ({ rooms: [] }));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to list active rooms');
        }
        return data;
    },

    async createClassroomRoom(payload: {
        hostId: string;
        hostName: string;
        hostRole?: string;
        mode: ClassroomMode;
        hostParticipates?: boolean;
        questionTimeSec?: number;
        quizData: {
            id?: string;
            title: string;
            questions: Array<{
                id?: string | number;
                question: string;
                options: string[];
                codeSnippet?: string;
                imageUrl?: string;
                correctAnswer: string | number;
                points?: number;
                explanation?: string;
            }>;
        };
    }): Promise<{ room: ClassroomRoomState }> {
        const response = await fetchWithFallback('/classroom/rooms', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to create classroom room');
        }
        return data;
    },

    async joinClassroomRoom(pin: string, payload: { userId?: string; name: string; role?: string }): Promise<{ room: ClassroomRoomState; joinedUserId: string }> {
        const response = await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}/join`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to join classroom room');
        }
        return data;
    },

    async getClassroomRoomState(pin: string, version?: number): Promise<{ unchanged?: boolean; version?: number; serverNow?: string; room?: ClassroomRoomState }> {
        const query = typeof version === 'number' && version > 0 ? `?version=${version}` : '';
        const response = await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}/state${query}`);
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Classroom room unavailable');
        }
        return data;
    },

    async updateClassroomSettings(pin: string, settings: { mode?: ClassroomMode; hostParticipates?: boolean; questionTimeSec?: number }): Promise<{ room: ClassroomRoomState }> {
        const response = await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}/settings`, {
            method: 'PATCH',
            headers: getHeaders(),
            body: JSON.stringify(settings)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to update settings');
        }
        return data;
    },

    async toggleClassroomPracticeBot(pin: string, action: 'add' | 'remove', botId?: string): Promise<{ room: ClassroomRoomState }> {
        const response = await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}/bot`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ action, botId })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to update practice student');
        }
        return data;
    },

    async startClassroomRoom(pin: string, options?: { mode?: ClassroomMode; hostParticipates?: boolean }): Promise<{ room: ClassroomRoomState }> {
        const response = await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}/start`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(options || {})
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to launch live classroom');
        }
        return data;
    },

    async submitClassroomAnswer(pin: string, payload: { userId: string; questionIndex: number; answerIndex: number; timedOut?: boolean; autoAnswer?: boolean }): Promise<{ room: ClassroomRoomState }> {
        const response = await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}/submit`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to submit answer');
        }
        return data;
    },

    async revealClassroomQuestion(pin: string): Promise<{ room: ClassroomRoomState }> {
        const response = await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}/reveal`, {
            method: 'POST',
            headers: getHeaders()
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to reveal question');
        }
        return data;
    },

    async nextClassroomQuestion(pin: string): Promise<{ room: ClassroomRoomState }> {
        const response = await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}/next`, {
            method: 'POST',
            headers: getHeaders()
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to advance question');
        }
        return data;
    },

    async inviteToClassroomRoom(pin: string, payload: { toUserId: string; fromUser: { id: string; name: string }; quizTitle?: string }): Promise<{ success: boolean }> {
        const response = await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}/invite`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to send invite');
        }
        return data;
    },

    async leaveClassroomRoom(pin: string, userId: string): Promise<void> {
        await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}/leave`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ userId })
        }).catch(() => {});
    },

    async closeClassroomRoom(pin: string): Promise<void> {
        await fetchWithFallback(`/classroom/rooms/${encodeURIComponent(pin.trim())}`, {
            method: 'DELETE',
            headers: getHeaders()
        }).catch(() => {});
    },

    async claimArcadeXp(payload: {
        mode: 'hunt' | 'harvest' | 'smash' | 'dash';
        durationSeconds: number;
        score: number;
        arcadeXpEarned: number;
    }): Promise<{
        awardedPlatformXp: number;
        dailyEarned: number;
        dailyCap: number;
        dailyRemaining: number;
        xp: number;
        level: number;
    }> {
        const response = await fetchWithFallback('/users/arcade-xp', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to sync arcade XP');
        }
        return data;
    },

    async refineJsonWithAi(
        payload: {
            jsonContent: string;
            contentType?: string;
            keepInstructions?: string;
            preserveFlags?: Record<string, boolean>;
            upgradeGoals?: string;
            sourceContext?: string;
            sourceFile?: File | null;
        },
        userId?: string
    ): Promise<{
        success: boolean;
        model: string;
        detectedType: string;
        originalNormalized: unknown;
        refined: unknown;
        auditIssues: Array<{ severity: 'error' | 'warning' | 'tip'; path: string; message: string }>;
        summary: string;
        improvements: string[];
    }> {
        let response: Response;
        if (payload.sourceFile) {
            const formData = new FormData();
            formData.append('jsonContent', payload.jsonContent);
            formData.append('contentType', payload.contentType || 'auto');
            formData.append('keepInstructions', payload.keepInstructions || '');
            formData.append('preserveFlags', JSON.stringify(payload.preserveFlags || {}));
            formData.append('upgradeGoals', payload.upgradeGoals || '');
            formData.append('sourceContext', payload.sourceContext || '');
            formData.append('sourceFile', payload.sourceFile);

            const headers = getHeaders(userId);
            delete headers['Content-Type'];

            response = await fetchWithFallback('/ai/refine-json', {
                method: 'POST',
                headers,
                body: formData
            });
        } else {
            response = await fetchWithFallback('/ai/refine-json', {
                method: 'POST',
                headers: getHeaders(userId),
                body: JSON.stringify({
                    jsonContent: payload.jsonContent,
                    contentType: payload.contentType || 'auto',
                    keepInstructions: payload.keepInstructions || '',
                    preserveFlags: payload.preserveFlags || {},
                    upgradeGoals: payload.upgradeGoals || '',
                    sourceContext: payload.sourceContext || ''
                })
            });
        }

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Failed to refine JSON with AI');
        }
        return data;
    },

    async chatWithStudyBuddy(payload: {
        message: string;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        language?: 'en' | 'ar-EG';
    }): Promise<{
        success: boolean;
        reply: string;
        mood: 'happy' | 'excited' | 'cool' | 'neutral';
        onTopic: boolean;
        suggestedActions: Array<{ label: string; route: string }>;
        blocked?: boolean;
    }> {
        const response = await fetchWithFallback('/ai/buddy-chat', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || 'Study Buddy is taking a quick breather. Try again shortly!');
        }
        return data;
    },

    async getWorkspaceLayout(scope: 'admin' | 'teacher'): Promise<{ layout: Record<string, unknown> | null }> {
        const response = await fetchWithFallback(`/users/workspace-layout/${scope}`, {
            method: 'GET',
            headers: getHeaders(),
        });
        if (!response.ok) {
            return { layout: null };
        }
        return response.json().catch(() => ({ layout: null }));
    },

    async saveWorkspaceLayout(
        scope: 'admin' | 'teacher',
        layout: Record<string, unknown>
    ): Promise<{ layout: Record<string, unknown> | null }> {
        const response = await fetchWithFallback(`/users/workspace-layout/${scope}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ layout }),
        });
        if (!response.ok) {
            return { layout: null };
        }
        return response.json().catch(() => ({ layout: null }));
    }
};

