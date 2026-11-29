export interface Quiz {
    id: string;
    _id?: string;
    title: string;
    description: string;
    category: string;
    difficulty: string;
    timeLimit: number;
    passingScore: number;
    coinsReward?: number;
    xpReward?: number;
    icon: string;
    quizType?: 'quiz' | 'exam' | 'pool'; // Type: regular quiz, exam, or question pool
    isQuestionPool?: boolean;
    questionsPerAttempt?: number;
    subjectId?: string;
    moduleId?: string;
    isTournamentOnly?: boolean;
    isVisible?: boolean;
    linkedTrackId?: string;
    linkedModuleId?: string;
    reviewMode?: boolean;
    shuffleQuestions?: boolean; // Enforced true across the platform (questions are always shuffled).
    isProctored?: boolean; // Enable strict proctoring mode
    requireFullscreen?: boolean; // Force fullscreen during quiz
    disableCopyPaste?: boolean; // Block clipboard copy/paste and right-click
    strictTabSwitchLimit?: number; // Max allowed tab switches before penalty or auto-submit
    questions: Question[];
}

export interface Question {
    id: number;
    type?: 'multiple-choice' | 'text' | 'code-output' | 'ordering' | 'matching' | string;
    part?: string;
    question: string;
    options?: string[];
    correctAnswer?: string | number | string[] | Record<string, string> | unknown;
    explanation: string;
    points: number;
    imageUrl?: string;
    codeSnippet?: string;
    audioUrl?: string;
    videoUrl?: string;
    videoTimestamp?: number;
    orderingItems?: string[];
    matchingPairs?: { left: string; right: string }[];
    isCompiler?: boolean;
    compilerConfig?: CompilerConfig;
    shuffleOptions?: boolean; // Enforced true across the platform (answer options are always shuffled).
}

export interface CompilerConfig {
    language: string;
    allowedLanguages?: string[];
    initialCode?: string;
    referenceCode?: string;
}

export interface DetailedAnswer {
    selected: string | number | string[] | Record<string, string> | null | undefined;
    isCorrect: boolean;
    type: string;
    awardedPoints?: number;
    matchPercentage?: number;
    aiReviewed?: boolean;
    aiFeedback?: string;
    pendingAdminReview?: boolean;
    adminReviewed?: boolean;
}

export type AttemptAnswers = Record<string | number, DetailedAnswer | string | number | null | undefined>;

export interface Badge {
    id: string;
    name: string;
    description: string;
    icon: string;
    dateEarned?: string;
    rarity?: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
    category?: string;
    title?: string;
    xpReward?: number;
}

export interface BadgeCriteria {
    type: 'total_attempts' | 'total_score' | 'streak' | 'level' |
    'perfect_score' | 'speed_demon' | 'quiz_completion' |
    'exam_pass' | 'tournament_win' | 'tournament_participate' |
    'track_completion' | 'module_completion' | 'friend_count' |
    'challenge_wins' | 'manual' | 'clans' | 'clan_contribution' |
    'track_started' | 'track_modules' | 'challenges' | string;
    threshold?: number;
    quizId?: string;
    trackId?: string;
    tournamentId?: string;
    operator?: '>=' | '>' | '=' | '<' | '<=';
}

export interface BadgeDefinition {
    _id?: string;
    id: string;
    name: string;
    description: string;
    icon: string;
    criteria?: BadgeCriteria;
    rarity?: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
    category?: string;
    title?: string;
    xpReward?: number;
}

export interface UserData {
    userId: string;
    name: string;
    email: string;
    role?: 'user' | 'student' | 'teacher' | 'admin';
    isAdmin?: boolean;
    password?: string;
    totalScore: number;
    totalTime: number; // in seconds
    totalAttempts: number;
    rank?: number | null; // Optional, calculated dynamically

    // Gamification
    xp: number;
    level: number;
    streak: number;
    lastLoginDate: string;
    lastLoginMethod?: 'email' | 'google' | null;
    lastStreakClaimDate?: string;
    badges: Badge[];
    equippedBadgeId?: string | null;
    avatar?: AvatarConfig;
    unlockedItems?: string[];
    createdAt?: string;
    friends?: string[]; // userIds
    friendRequests?: {
        from: string;
        to: string;
        status: 'pending' | 'accepted' | 'rejected';
        createdAt: string;
    }[];
    coins?: number;
    inventory?: { itemId: string; quantity: number }[];
    powerUps?: { type: string; quantity: number }[];
    dailyChallengeDate?: string;
    dailyChallengeCompleted?: boolean;
    dailyChallengeStreak?: number;
    skillTracks?: {
        trackId: string;
        unlockedModules: string[];
        completedModules: string[];
    }[];
    primaryTrackId?: string;
    unlockedTracks?: string[];
    clanId?: string;
    preferredLanguage?: 'en' | 'ar-EG' | null;
    clanInvites?: {
        clanId: string;
        clanName: string;
        invitedBy: string;
        createdAt: string;
    }[];
    relationship?: 'none' | 'friend' | 'pending_incoming' | 'pending_outgoing';
}

export interface TrackRequest {
    requestId: string;
    userId: string;
    userName: string;
    userEmail: string;
    subjectId: string;
    subjectTitle: string;
    reason?: string;
    adminNote?: string;
    reRequestNote?: string;
    reRequestCount?: number;
    status: 'pending' | 'approved' | 'rejected';
    requestedAt: string;
    reviewedAt?: string;
    reviewedBy?: string;
}

export interface AvatarConfig {
    skinColor: string;
    hairStyle: string;
    hairColor: string;
    accessory: string;
    backgroundColor: string;
    mood: 'happy' | 'neutral' | 'cool' | 'excited';
    gender: 'male' | 'female';
    clothing: 'shirt' | 'hoodie' | 'blazer' | 'dress' | 'tshirt' | 'jacket' | 'sweater' | 'tank' | 'jersey' | 'kimono' | 'astronaut' | 'varsity';
    outfitColor?: string;
    bottoms?: 'jeans' | 'joggers' | 'shorts' | 'cargo' | 'skirt' | 'chinos';
    bottomsColor?: string;
    shoes?: 'sneakers' | 'high_tops' | 'boots' | 'cleats' | 'loafers' | 'slides';
    shoesColor?: string;
    frame?: 'none' | 'gold' | 'diamond' | 'cyberpunk';
}

export interface PoolProgressData {
    seenCount: number;
    totalCount: number;
    percentage: number;
    cycle: number;
    justCompletedPool?: boolean;
    remainingCount?: number;
}

export interface QuestionPoolProgress {
    userId: string;
    quizId: string;
    seenQuestionIds: (number | string)[];
    completedCycles: number;
    lastAttemptAt?: string;
}

export interface QuizSessionResponse {
    quiz: Quiz;
    isQuestionPool: boolean;
    totalPoolQuestions: number;
    seenCount?: number;
    remainingCount?: number;
    questionsInAttempt: number;
    completedCycles?: number;
    poolCompletionPercentage?: number;
    justResetCycle?: boolean;
}

export interface IntegrityTelemetryEvent {
    type: 'tab_hidden' | 'window_blur' | 'copy_attempt' | 'paste_attempt' | 'fullscreen_exit' | 'rapid_guess' | 'context_menu';
    timestamp: string | number;
    questionIndex?: number;
    details?: string;
}

export interface IntegrityTelemetry {
    tabSwitches: number;
    focusLossCount: number;
    copyPasteAttempts: number;
    fullscreenExits?: number;
    rapidGuesses?: number;
    timePerQuestion?: Record<number | string, number>;
    events?: IntegrityTelemetryEvent[];
    integrityScore?: number;
}

export interface AttemptData {
    id?: number;
    attemptId: string;
    userId: string;
    userName: string;
    userEmail: string;
    quizId: string;
    quizTitle: string;
    tournamentId?: string;
    score: number;
    totalQuestions: number;
    percentage: number;
    timeTaken: number;
    answers: AttemptAnswers; // questionId -> optionId (for multiple choice) or answer text or answer object
    reviewStatus?: 'completed' | 'pending' | 'reviewed';
    feedback?: Record<string, unknown>;
    completedAt: string;
    passed: boolean;
    powerUpsUsed?: string[];
    isQuestionPool?: boolean;
    questionIds?: (string | number)[];
    poolProgress?: PoolProgressData;
    attemptQuestions?: Question[];
    telemetry?: IntegrityTelemetry;
}

export interface QuizResult {
    score: number;
    totalQuestions: number;
    percentage: number;
    timeTaken: number;
    answers: AttemptAnswers;
    passed: boolean;
    reviewStatus?: 'completed' | 'pending' | 'reviewed';
    feedback?: Record<string | number, string>;
    powerUpsUsed?: string[];
    isQuestionPool?: boolean;
    poolProgress?: PoolProgressData;
    attemptQuestions?: Question[];
    telemetry?: IntegrityTelemetry;
    newBadges?: Badge[];
}

export interface ChallengeData {
    token: string;
    quizId: string;
    fromId: string;
    toId: string;
    type?: 'async' | 'live';
    roomId?: string;
    fromName?: string;
    timestamp?: number;
    status: 'pending' | 'completed';
    fromResult?: {
        score: number;
        percentage: number;
        timeTaken: number;
        completedAt: string;
    } | null;
    toResult?: {
        score: number;
        percentage: number;
        timeTaken: number;
        completedAt: string;
    } | null;
    createdAt: string;
    quiz?: {
        id: string;
        title: string;
        description?: string;
        icon?: string;
        timeLimit?: number;
    };
    fromUser?: { userId: string; name: string };
    toUser?: { userId: string; name: string };
}

export interface ShopItem {
    itemId: string;
    name: string;
    description?: string;
    type: string;
    price: number;
    payload?: Record<string, unknown>;
}

// --- Graph & Roadmap Types ---
export type NodeType = "core" | "optional" | "achievement" | "milestone" | "project" | "quiz" | "exam";
export const NodeType = {
    CORE: "core" as NodeType,
    OPTIONAL: "optional" as NodeType,
    ACHIEVEMENT: "achievement" as NodeType,
    MILESTONE: "milestone" as NodeType,
    PROJECT: "project" as NodeType,
    QUIZ: "quiz" as NodeType,
    EXAM: "exam" as NodeType
};

export type NodeState = "locked" | "available" | "in_progress" | "completed" | "hidden";
export const NodeState = {
    LOCKED: "locked" as NodeState,
    AVAILABLE: "available" as NodeState,
    IN_PROGRESS: "in_progress" as NodeState,
    COMPLETED: "completed" as NodeState,
    HIDDEN: "hidden" as NodeState
};

export type UnlockRule =
    | { type: "ALL"; nodes: string[] }
    | { type: "ANY"; nodes: string[] }
    | { type: "XP"; value: number }
    | { type: "BADGE"; value: string };

export interface Resource {
    id: string;
    title: string;
    url: string;
    type: 'video' | 'article' | 'pdf';
}

/**
 * Represents a lesson/topic within a SkillModule (chapter).
 * Enables granular progress tracking within a node.
 */
export interface SubModule {
    id: string;
    title: string;
    state: 'locked' | 'available' | 'completed';
    xp: number;
    quizId?: string;
    videoUrl?: string;
}

export interface SkillModule {
    moduleId: string;
    title: string;
    description?: string;
    level: number;
    parentId?: string; // Legacy tree support
    quizId?: string; // @deprecated
    quizIds?: string[];
    badgeId?: string;
    videoUrl?: string;
    resources?: Resource[];

    // Graph Properties
    type: NodeType | 'core' | 'optional' | 'achievement' | 'milestone' | 'exam'; // Backward compat
    status?: NodeState | 'locked' | 'available' | 'in-progress' | 'completed'; // Backward compat
    xpReward?: number;
    icon?: string;
    progress?: number;
    coordinates?: { x: number; y: number };
    prerequisites?: string[];
    unlockRule?: UnlockRule;
    connections?: string[]; // Legacy

    // Sub-modules (lessons within this chapter)
    subModules?: SubModule[];
}

export interface SkillTrack {
    trackId: string;
    title: string;
    description?: string;
    category?: string;
    subjectId?: string;
    icon?: string;
    isVisible?: boolean;
    modules: SkillModule[];
}

export interface TournamentParticipant {
    userId: string;
    userName: string;
    userEmail?: string;
    userAvatar?: string | AvatarConfig;
    status: 'pending' | 'approved' | 'rejected';
    requestedAt: string;
    approvedAt?: string;
    attemptId?: string;
    score?: number;
    percentage?: number;
    timeTaken?: number;
    submittedAt?: string;
}

export interface TournamentCustomQuestion {
    id: string;
    text: string;
    type?: string;
    options: string[];
    correctAnswer: string | number;
    explanation?: string;
    points?: number;
    codeSnippet?: string;
    orderingItems?: string[];
    matchingPairs?: { left: string; right: string }[];
    imageUrl?: string;
}

export interface TournamentCustomQuiz {
    title: string;
    description?: string;
    timeLimit?: number;
    passingScore?: number;
    questions: TournamentCustomQuestion[];
}

export interface Tournament {
    tournamentId: string;
    name: string;
    description?: string;
    startsAt: string;
    endsAt: string;
    durationMinutes?: number;
    status: 'scheduled' | 'live' | 'completed' | string;
    quizMode?: 'assigned' | 'custom';
    quizIds?: string[];
    customQuiz?: TournamentCustomQuiz;
    requiresApproval?: boolean;
    resultsRevealed?: boolean;
    revealedAt?: string;
    participants?: (TournamentParticipant | string)[];
    rewardBadgeId?: string;
    rewardItemId?: string;
    rewardCoins?: number;
    rewardXp?: number;
    createdAt?: string;
    updatedAt?: string;
    // Computed / aggregated fields from backend
    participantsCount?: number;
    approvedCount?: number;
    pendingCount?: number;
    submittedCount?: number;
    myStatus?: 'none' | 'pending' | 'approved' | 'rejected' | string;
    myParticipation?: TournamentParticipant | null;
    hasSubmitted?: boolean;
    myAttemptId?: string | null;
}

export interface TournamentLiveSession {
    userId: string;
    userName: string;
    userEmail?: string;
    userAvatar?: string;
    currentQuestion: number;
    totalQuestions: number;
    score: number;
    answersCount: number;
    status: 'answering' | 'focus_lost' | 'submitted' | string;
    timeElapsed: number;
    lastActive: number;
    submittedAt?: string;
    percentage?: number;
}

export interface TournamentLeaderboardEntry {
    rank: number;
    userId: string;
    userName: string;
    userEmail?: string;
    userAvatar?: string;
    score: number;
    percentage: number;
    timeTaken: number;
    submittedAt: string;
    attemptId?: string;
}

export interface TournamentLeaderboardResponse {
    resultsRevealed: boolean;
    revealedAt?: string;
    totalParticipants?: number;
    submittedCount?: number;
    message?: string;
    leaderboard?: TournamentLeaderboardEntry[];
    mySubmission?: {
        submittedAt: string;
        timeTaken?: number;
    } | null;
}

export interface TournamentHistoryItem {
    tournamentId: string;
    name: string;
    description?: string;
    startsAt: string;
    endsAt: string;
    totalParticipants: number;
    podium: {
        rank: number;
        userName: string;
        userAvatar?: string;
        score: number;
        percentage: number;
        timeTaken: number;
    }[];
    resultsRevealed?: boolean;
    rewardBadgeId?: string;
}

export interface TeacherReviewQuestion {
    index: number;
    id: string;
    text: string;
    type: string;
    options: string[];
    codeSnippet?: string;
    points: number;
    correctAnswer: string | number;
    studentAnswer: string | number | boolean | Record<string, unknown> | null | undefined;
    isCorrect: boolean;
    explanation: string;
    feedback?: string;
}

export interface TeacherReviewData {
    tournamentName: string;
    tournamentId: string;
    studentName: string;
    studentEmail?: string;
    studentId: string;
    score: number;
    percentage: number;
    totalQuestions: number;
    timeTaken: number;
    completedAt: string;
    passed?: boolean;
    telemetry?: Record<string, unknown>;
    questions: TeacherReviewQuestion[];
}

export interface DailyChallengeDef {
    date: string; // ISO date
    compilerQuestionId: string;
    rewardCoins?: number;
    rewardXP?: number;
    rewardBadgeId?: string;
    rewardItemId?: string;
}

/** @deprecated Use DailyChallengeDef for backend compatibility, DailyCompilerChallenge for frontend */
export interface LegacyDailyChallengeDef {
    date: string;
    title: string;
    description: string;
    quizId?: string;
    criteria?: {
        type: 'complete_quiz' | 'min_score' | 'speed_run';
        threshold: number;
    };
    rewardCoins: number;
    rewardXP: number;
    rewardBadgeId?: string;
    rewardItemId?: string;
}

export interface CompilerQuestion {
    questionId: string;
    title: string;
    description: string;
    referenceCode?: string; // Only visible to admin
    language: string;
    difficulty: 'easy' | 'medium' | 'hard';
    category: string;
    hints?: string[];
    rewardCoins: number;
    rewardXP: number;
    isActive: boolean;
    usageCount?: number;
    lastUsedAt?: string;
    createdAt?: string;
    stats?: {
        totalSubmissions: number;
        passCount: number;
        passRate: number;
        averageScore: number;
    };
}

export interface CompilerSubmissionResult {
    score: number;
    feedback: string;
    passed: boolean;
    passThreshold: number;
    tier?: string;
    giftLabel?: string;
    allTiersCompleted?: boolean;
    rewards: {
        coins: number;
        xp: number;
        streak: number;
        giftLabel?: string;
        allTiersCompleted?: boolean;
        passedCount?: number;
    } | null;
    streak: number;
    alreadyCompleted?: boolean;
}

export interface DailyChallengeTier {
    questionId: string;
    question: {
        questionId: string;
        title: string;
        description: string;
        language: string;
        difficulty: 'easy' | 'medium' | 'hard';
        category: string;
        hints: string[];
    };
    rewards: {
        coins: number;
        xp: number;
        giftLabel?: string;
        badgeId?: string;
        itemId?: string;
    };
    completed: boolean;
}

export interface DailyCompilerChallenge {
    challengeId: string;
    date: string;
    question: {
        questionId: string;
        title: string;
        description: string;
        language: string;
        difficulty: 'easy' | 'medium' | 'hard';
        category: string;
        hints: string[];
    };
    rewards: {
        coins: number;
        xp: number;
        giftLabel?: string;
        badgeId?: string;
        itemId?: string;
    };
    tiers?: {
        easy?: DailyChallengeTier | null;
        medium?: DailyChallengeTier | null;
        hard?: DailyChallengeTier | null;
    };
    completedCount?: number;
    totalTiers?: number;
    allCompleted?: boolean;
    streak: number;
    completed: boolean;
    passThreshold: number;
    isArchived?: boolean;
}

export interface DailyChallengeCalendarTier {
    questionId: string;
    title: string;
    difficulty: string;
    completed: boolean;
    giftLabel?: string;
}

export interface DailyChallengeCalendarDay {
    challengeId: string;
    date: string;
    dateString: string;
    totalTiers: number;
    completedTiers: number;
    allCompleted: boolean;
    isPartiallyCompleted: boolean;
    tiers: {
        easy?: DailyChallengeCalendarTier | null;
        medium?: DailyChallengeCalendarTier | null;
        hard?: DailyChallengeCalendarTier | null;
    };
}

export interface DailyChallengeCalendarResponse {
    month: number;
    year: number;
    days: DailyChallengeCalendarDay[];
}

// Badge Tree System Types
export interface BadgeNode {
    badgeId: string;
    name: string;
    description: string;
    icon: string;
    unlockCriteria: BadgeCriteria[];
    rewards: {
        xp: number;
        coins: number;
        powerUps?: { type: string; quantity: number }[];
    };
    color?: string;
    rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
    category?: string;
    title?: string;
    trees: string[];
    createdAt: string;
    updatedAt?: string;
}

export interface BadgeTreeNode {
    badgeId: string;
    position: {
        x: number;
        y: number;
        tier: number;
    };
    prerequisites: string[];
    isRoot: boolean;
    isSpecial: boolean;
    badge?: BadgeNode; // Populated badge details
    isUnlocked?: boolean; // User-specific
    canUnlock?: boolean; // User-specific
    userBadge?: Badge; // User's earned badge
}

export interface BadgeTree {
    treeId: string;
    name: string;
    description?: string;
    type: 'basic' | 'track';
    trackId?: string;
    icon?: string;
    isActive: boolean;
    nodes: BadgeTreeNode[];
    createdAt: string;
    updatedAt: string;
}

export interface UserBadgeProgress {
    treeId: string;
    treeName: string;
    treeType: 'basic' | 'track';
    treeIcon?: string;
    totalBadges: number;
    earnedBadges: number;
    progress: number; // percentage
    nextUnlockable: BadgeNode[];
    recentlyEarned: Badge[];
}

export interface ClanMember {
    userId: string;
    role: 'leader' | 'elder' | 'member';
    userRole?: 'user' | 'student' | 'teacher' | 'admin';
    joinedAt: string;
    contribution: number;
    name?: string;
    email?: string;
    avatar?: AvatarConfig;
    xp?: number;
    totalScore?: number;
    equippedBadgeId?: string | null;
    equippedBadge?: {
        id: string;
        name: string;
        title?: string;
        icon: string;
        rarity?: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
    } | null;
}

export interface ClassCompletedSession {
    moduleId: string;
    completedAt: string;
    completedBy?: string;
    note?: string;
}

export interface ClassHomeworkAlert {
    alertId: string;
    moduleId: string;
    moduleTitle: string;
    quizId?: string;
    targetUserIds: string[];
    message: string;
    createdBy?: string;
    createdAt: string;
}

export interface ClanLogo {
    shape?: "rounded" | "circle" | "shield" | "hexagon" | "diamond";
    icon?: string;
    bgColor?: string;
    iconColor?: string;
    showTag?: boolean;
    customUrl?: string;
}

export interface Clan {
    clanId: string;
    name: string;
    tag: string;
    description: string;
    leaderId: string;
    logo?: ClanLogo;
    leaderName?: string;
    memberCount?: number;
    totalXP: number;
    level: number;
    isPublic: boolean;
    inviteCode?: string;
    trackId?: string | null;
    subjectId?: string | null;
    track?: SkillTrack | null;
    completedSessions?: ClassCompletedSession[];
    homeworkAlerts?: ClassHomeworkAlert[];
    members: ClanMember[];
    activeJoinRequests?: {
        userId: string;
        createdAt: string;
    }[];
    announcementBanner?: {
        text: string;
        url: string;
        buttonText?: string;
        updatedAt?: string;
    };
    announcements?: ClanAnnouncement[];
    chatMessages?: ClanChatMessage[];
    createdAt: string;
}

export interface ClassSummary {
    clanId: string;
    name: string;
    tag: string;
    description: string;
    leaderId: string;
    leaderName: string;
    isPublic: boolean;
    logo?: ClanLogo;
    inviteCode?: string;
    trackId?: string | null;
    subjectId?: string | null;
    trackTitle?: string | null;
    trackIcon?: string | null;
    totalSessions: number;
    finishedSessionsCount: number;
    memberCount: number;
    myRole: 'teacher' | 'student';
    createdAt: string;
}

export interface ClassInvitePreview {
    clanId: string;
    name: string;
    tag: string;
    description: string;
    logo?: ClanLogo;
    inviteCode: string;
    leaderId: string;
    leaderName: string;
    memberCount: number;
    trackId?: string | null;
    trackTitle?: string | null;
    trackIcon?: string | null;
    totalSessions: number;
    isMember: boolean;
}

export interface ClassSessionHomeworkQuiz {
    id: string;
    title: string;
    passingScore: number;
    questionsCount: number;
}

export interface ClassSessionStatus {
    moduleId: string;
    title: string;
    description: string;
    level: number;
    type: string;
    isFinished: boolean;
    finishedAt?: string | null;
    note?: string;
    subModulesCount: number;
    subModules?: { id: string; title: string }[];
    quizzes: ClassSessionHomeworkQuiz[];
    completedStudentsCount: number;
    totalStudentsCount: number;
    incompleteStudentIds: string[];
}

export interface StudentQuizProgress {
    quizId: string;
    title: string;
    passingScore: number;
    attempted: boolean;
    passed: boolean;
    bestPercentage: number;
    attemptsCount: number;
    lastAttemptAt?: string | null;
}

export interface ClassStudentHomework {
    userId: string;
    name: string;
    email?: string;
    avatar?: AvatarConfig | null;
    xp: number;
    totalScore: number;
    sessionProgress: Record<string, {
        status: 'completed' | 'in_progress' | 'not_started' | 'no_homework';
        quizzes: StudentQuizProgress[];
    }>;
    finishedHomeworkSessions: number;
    totalHomeworkSessions: number;
}

export interface ClassHomeworkStatusResponse {
    track: {
        trackId: string;
        title: string;
        description: string;
        icon: string;
        category: string;
        subjectId?: string | null;
    } | null;
    sessions: ClassSessionStatus[];
    students: ClassStudentHomework[];
    homeworkAlerts: ClassHomeworkAlert[];
}

export type SlideLayout = 'hero' | 'bullets' | 'split' | 'code' | 'comparison' | 'timeline' | 'checkup' | 'summary' | 'wireframe' | 'live-preview' | 'homework';
export type SlideMotion = 'fade-up' | 'slide-left' | 'zoom-in' | 'stagger' | 'pop' | 'flip';
export type PresentationTheme = 'dark-tech' | 'bento' | 'editorial' | 'neon';

export interface SlideVisualBlock {
    kind: 'page-structure' | 'split-cards' | 'footer-anatomy' | 'live-html' | 'checklist';
    sections?: {
        id: string;
        label: string;
        tag?: string;
        description?: string;
        code?: string;
        highlight?: boolean;
    }[];
    leftCard?: { title: string; body: string; tag?: string };
    rightCards?: { title: string; subtitle?: string; badge?: string }[];
    topNav?: { brand: string; links: string[] };
    columns?: { title: string; items: string[] }[];
    htmlPreview?: string;
    cssPreview?: string;
}

export interface SlideCheckupQuestion {
    question: string;
    options: string[];
    correctAnswer: number;
    explanation?: string;
    points?: number;
}

export interface MotionSlide {
    id: string;
    order?: number;
    layout: SlideLayout;
    motion: SlideMotion;
    title: string;
    subtitle?: string;
    body?: string;
    bullets?: string[];
    codeSnippet?: {
        language: string;
        code: string;
    };
    visualBlock?: SlideVisualBlock;
    callout?: string;
    speakerNotes?: string;
    durationSeconds?: number;
    checkupQuestion?: SlideCheckupQuestion;
}

export interface MotionPresentation {
    presentationId?: string;
    title: string;
    description?: string;
    trackId?: string | null;
    moduleId?: string | null;
    moduleIds?: string[];
    clanId?: string | null;
    createdBy?: string;
    creatorName?: string;
    creatorRole?: string;
    sourceFormat?: 'json' | 'xml' | 'ai_slides' | 'manual';
    theme: PresentationTheme;
    rawJson?: string;
    slides: MotionSlide[];
    xml?: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface ClanLeaderboardEntry {
    clanId: string;
    name: string;
    tag: string;
    totalXp?: number;
    totalXP?: number;
    level: number;
    memberCount: number;
    leaderName?: string;
    rank?: number;
    description?: string;
    isPublic?: boolean;
    logo?: ClanLogo;
}

export interface SubjectQuestion {
    id?: number | string;
    question: string;
    options?: string[];
    correctAnswer?: number;
    explanation?: string;
    type?: string;
    chapter?: string;
    points?: number;
}

export interface Material {
    _id: string;
    title: string;
    type: 'lesson' | 'exam_raw' | 'exam_processed' | 'content' | 'exam';
    isProcessed: boolean;
    uploadedAt: string;
    summary?: string;
    extractedQuestions?: SubjectQuestion[];
    originalName?: string;
    currentName?: string;
    status?: 'unchanged' | 'renamed' | 'replaced';
    replacementFile?: File;
    isEditingName?: boolean;
}

export interface Subject {
    _id: string;
    title: string;
    description: string;
    icon: string;
    materials: Material[];
    isVisible?: boolean;
    createdAt: string;
    oldQuestions?: SubjectQuestion[];
}

export interface ClanAnnouncement {
    id: string;
    authorId: string;
    authorName: string;
    content: string;
    isPinned: boolean;
    createdAt: string;
}

export interface ClanChatMessage {
    id: string;
    senderId: string;
    senderName: string;
    senderAvatar?: AvatarConfig | string | null;
    senderRole?: 'leader' | 'elder' | 'member';
    senderBadge?: {
        id: string;
        name: string;
        title?: string;
        icon: string;
        rarity?: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
    } | null;
    content: string;
    isEdited?: boolean;
    createdAt: string;
    updatedAt?: string;
}

export interface DirectChatMessage {
    id: string;
    senderId: string;
    senderName: string;
    receiverId: string;
    content: string;
    type: 'text' | 'challenge';
    challengeData?: {
        quizId?: string;
        quizTitle?: string;
        roomId?: string;
    };
    createdAt: string;
    isRead: boolean;
}

export interface DailyChallengeItem {
    _id?: string;
    challengeId?: string;
    date: string;
    compilerQuestionId?: string;
    compilerQuestion?: CompilerQuestion;
    tiers?: {
        easy?: { compilerQuestionId: string; rewardCoins: number; rewardXP: number; rewardBadgeId?: string; rewardItemId?: string; giftLabel?: string };
        medium?: { compilerQuestionId: string; rewardCoins: number; rewardXP: number; rewardBadgeId?: string; rewardItemId?: string; giftLabel?: string };
        hard?: { compilerQuestionId: string; rewardCoins: number; rewardXP: number; rewardBadgeId?: string; rewardItemId?: string; giftLabel?: string };
    };
    populatedTiers?: {
        easy?: { compilerQuestionId: string; rewardCoins: number; rewardXP: number; giftLabel?: string; question?: CompilerQuestion | null };
        medium?: { compilerQuestionId: string; rewardCoins: number; rewardXP: number; giftLabel?: string; question?: CompilerQuestion | null };
        hard?: { compilerQuestionId: string; rewardCoins: number; rewardXP: number; giftLabel?: string; question?: CompilerQuestion | null };
    };
    rewardCoins?: number;
    rewardXP?: number;
    rewardBadgeId?: string;
    rewardItemId?: string;
    quizId?: string;
    criteria?: unknown;
    _isNew?: boolean;
    title?: string;
}

export interface GeneratedQuestion {
    question: string;
    options: string[];
    correctAnswer: number;
}

export type NotificationTypeSlug =
    | 'new_quiz'
    | 'request_approved'
    | 'request_rejected'
    | 're_request'
    | 'track_request'
    | 'review_pending'
    | 'class_join_request'
    | 'class_member_joined'
    | 'class_assigned'
    | 'tournament_request'
    | 'system'
    | 'challenge'
    | 'badge'
    | 'tournament_invite'
    | 'homework_alert'
    | 'class_invite';

export interface AppNotification {
    notificationId: string;
    recipientId: string;
    recipientRole?: 'all' | 'student' | 'teacher' | 'admin';
    senderId?: string;
    senderName?: string;
    type: NotificationTypeSlug;
    title: string;
    message: string;
    note?: string;
    link?: string;
    metadata?: Record<string, unknown>;
    isRead: boolean;
    createdAt: string;
}

export interface QuestionOptionDistribution {
    optionIndex: number;
    text: string;
    count: number;
    percentage: number;
    isCorrect: boolean;
    isTopMisconception?: boolean;
}

export interface QuestionAnalyticsItem {
    key: string;
    quizId: string;
    quizTitle: string;
    tournamentId?: string;
    quizCategory: string;
    questionId: number | string;
    questionText: string;
    options: string[];
    correctAnswer?: number;
    explanation?: string;
    imageUrl?: string;
    codeSnippet?: string;
    type: string;
    totalAttempts: number;
    correctCount: number;
    wrongCount: number;
    failureRate: number;
    accuracy: number;
    mostCommonWrongChoice: string;
    mostCommonWrongCount: number;
    optionDistribution: QuestionOptionDistribution[];
    uniqueStudentsCount: number;
}

export interface QuestionAnalyticsSummary {
    totalQuestionsAnalyzed: number;
    avgFailureRate: number;
    avgAccuracy: number;
    totalAttemptsAnalyzed: number;
    hardestQuiz: { title: string; averageFailureRate: number } | null;
    mostMissedQuestion: QuestionAnalyticsItem | null;
    highFailureQuestionsCount?: number;
    averageAccuracy?: number;
    averageFailureRate?: number;
}

export interface QuestionAnalyticsResponse {
    success: boolean;
    summary: QuestionAnalyticsSummary;
    questions: QuestionAnalyticsItem[];
}

export interface AttemptQuestionBreakdown {
    questionId: number | string;
    questionIndex: number;
    question: string;
    options: string[];
    correctAnswer?: unknown;
    explanation?: string;
    points: number;
    imageUrl?: string;
    codeSnippet?: string;
    type: string;
    studentAnswer: unknown;
    isCorrect: boolean;
    isAnswered: boolean;
}

export interface DetailedAttemptData extends AttemptData {
    questionsBreakdown?: AttemptQuestionBreakdown[];
    summary?: {
        total: number;
        correct: number;
        wrong: number;
        unanswered?: number;
        percentage: number;
        score: number;
        passed: boolean;
        timeTaken: number;
    };
}

export interface LevelCohortData {
    name: string;
    users: number;
    totalScore: number;
    totalAttempts: number;
    avgScore: number;
    passRate: number;
    passes: number;
}

export interface PerformanceTierData {
    name: string;
    count: number;
    avgPercentage: number;
    totalAttempts: number;
    users: {
        userId: string;
        name: string;
        email: string;
        level: number;
        avgScore: number;
        attempts: number;
    }[];
}

export interface CategoryPerformanceData {
    category: string;
    totalAttempts: number;
    avgScore: number;
    passRate: number;
}

export interface CohortAnalyticsResponse {
    success: boolean;
    summary: {
        totalStudents: number;
        totalAttemptsEvaluated: number;
        levelCohorts: LevelCohortData[];
        performanceTiers: {
            high: PerformanceTierData;
            medium: PerformanceTierData;
            atRisk: PerformanceTierData;
        };
        categoryPerformance: CategoryPerformanceData[];
    };
}

export interface LiveProctoringSession {
    attemptId: string;
    userId: string;
    userName: string;
    userEmail: string;
    quizId: string;
    quizTitle: string;
    tournamentId?: string;
    score: number;
    percentage: number;
    passed: boolean;
    timeTaken: number;
    completedAt: string;
    telemetry: IntegrityTelemetry;
    riskLevel: 'clean' | 'moderate' | 'high';
}

export interface LiveProctoringResponse {
    success: boolean;
    summary: {
        totalMonitored: number;
        cleanCount: number;
        moderateCount: number;
        highRiskCount: number;
        avgIntegrityScore: number;
        totalTabSwitches: number;
        totalFocusLosses: number;
        totalCopyPastes: number;
        totalFullscreenExits: number;
        totalRapidGuesses: number;
    };
    sessions: LiveProctoringSession[];
}

export interface SupportTicket {
    _id?: string;
    ticketId: string;
    email: string;
    name?: string;
    subject: string;
    category?: 'technical' | 'bug' | 'scoring' | 'account' | 'feature' | 'general' | string;
    message: string;
    userId?: string;
    status: 'open' | 'in_progress' | 'resolved' | 'closed';
    emailDeliveryStatus?: 'sent' | 'failed' | 'simulated';
    emailDeliveryError?: string;
    emailDeliveryMessageId?: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface ClassAnalyticsOverview {
    totalStudents: number;
    activeStudents7d: number;
    atRiskCount: number;
    classAvgScore: number;
    classPassRate: number;
    totalQuizAttempts: number;
    totalTimeMinutes: number;
    finishedSessionsCount: number;
    totalSessionsCount: number;
    homeworkCompletionRate: number;
}

export interface ClassSessionAnalyticsItem {
    moduleId: string;
    title: string;
    level: number;
    isFinished: boolean;
    quizCount: number;
    completedStudents: number;
    pendingStudents: number;
    completionRate: number;
    attemptsCount: number;
    avgScore: number;
}

export interface ClassWeakTopicItem {
    topic: string;
    category: string;
    quizId: string;
    wrongCount: number;
    totalAnswered: number;
    errorRate: number;
    accuracy: number;
    affectedStudentsCount: number;
    sampleMistakes?: Array<{
        studentName: string;
        question: string;
        userAnswer: string;
        correctAnswer: string;
    }>;
}

export interface ClassStudentAnalyticsItem {
    userId: string;
    name: string;
    email: string;
    avatar?: AvatarConfig | null;
    xp: number;
    level: number;
    streak: number;
    lastActiveAt: string;
    attemptsCount: number;
    avgScore: number;
    passRate: number;
    totalTimeSeconds: number;
    finishedHomeworkSessions: number;
    totalHomeworkSessions: number;
    homeworkCompletionRate: number;
    recentTrend: 'improving' | 'declining' | 'stable';
    riskLevel: 'on_track' | 'needs_attention' | 'at_risk';
    weakTopics: Array<{
        topic: string;
        category: string;
        quizId: string;
        wrongCount: number;
        totalAnswered: number;
        errorRate: number;
        accuracy: number;
    }>;
    wrongAnswers: Array<{
        quizId: string;
        quizTitle: string;
        question: string;
        codeSnippet?: string;
        userAnswer: string;
        correctAnswer: string;
        explanation?: string;
        completedAt: string;
    }>;
    recentScores: Array<{
        quizId: string;
        quizTitle: string;
        percentage: number;
        passed: boolean;
        completedAt: string;
    }>;
}

export interface ClassActivityLogItem {
    id: string;
    type: 'quiz_attempt' | 'homework_alert' | 'session_completed' | 'member_joined';
    studentId: string;
    studentName: string;
    studentAvatar?: AvatarConfig | null;
    title: string;
    quizId?: string;
    score?: number;
    totalQuestions?: number;
    percentage?: number;
    passed?: boolean;
    timeTaken?: number;
    integrityScore?: number;
    tabSwitches?: number;
    message?: string;
    timestamp: string;
}

export interface ClassAnalyticsResponse {
    overview: ClassAnalyticsOverview;
    sessionAnalytics: ClassSessionAnalyticsItem[];
    weakTopics: ClassWeakTopicItem[];
    students: ClassStudentAnalyticsItem[];
    activityLogs: ClassActivityLogItem[];
}

export interface GeneratedSlideQuestion {
    id: number;
    type: 'multiple-choice' | 'text';
    question: string;
    codeSnippet?: string;
    options: string[];
    correctAnswer: number | string;
    explanation: string;
    points: number;
    bloomLevel?: string;
    targetedMisconception?: string;
    sourceSlideTitle?: string;
}

export interface GenerateQuestionsFromSlidesResponse {
    success: boolean;
    usedAi: boolean;
    model?: string;
    suggestedTitle: string;
    suggestedDescription: string;
    pedagogicalSummary: string;
    questions: GeneratedSlideQuestion[];
}

export interface TeacherAiToolkitResponse {
    success: boolean;
    usedAi: boolean;
    mode: 'class_coach' | 'lesson_plan' | 'homework_rubric';
    data: {
        headline?: string;
        reteachTopics?: Array<{ topic: string; whyStudentsStruggle: string; boardDemoIdea: string }>;
        studentInterventions?: Array<{ studentName: string; statusSummary: string; recommendedAction: string; draftMessage: string }>;
        nextSessionOpening?: string;
        lessonTitle?: string;
        estimatedMinutes?: number;
        warmupHook?: string;
        segments?: Array<{ phase: string; minutes: number; teacherMoves: string; checkForUnderstanding: string }>;
        commonMistakesToWatch?: string[];
        exitTicketQuestion?: string;
        assignmentTitle?: string;
        objective?: string;
        checklist?: string[];
        rubric?: Array<{ criterion: string; points: number; excellent: string; needsWork: string }>;
        starterHints?: string[];
    };
}

export type ClassroomMode = 'turn_based' | 'simultaneous';
export type ClassroomGameState = 'lobby' | 'question' | 'reveal' | 'game_over';

export interface ClassroomPlayer {
    id: string;
    name: string;
    role: 'teacher' | 'student' | 'admin' | 'user' | string;
    isHost: boolean;
    isBot: boolean;
    isSpectator: boolean;
    score: number;
    streak: number;
    correctCount: number;
    answeredCount: number;
    hasSubmitted: boolean;
    lastAnswerCorrect?: boolean;
    lastAnswerPoints?: number;
    lastSelectedOption?: number;
    lastResponseMs?: number;
}

export interface ClassroomQuestionDTO {
    id: string | number;
    index: number;
    question: string;
    options: string[];
    codeSnippet?: string;
    imageUrl?: string;
    points: number;
    correctAnswer?: number;
    explanation?: string;
}

export interface ClassroomTurnResult {
    playerId: string;
    playerName: string;
    userRole: string;
    questionIndex: number;
    answerIndex: number;
    isCorrect: boolean;
    points: number;
    timeSpentMs: number;
    timedOut: boolean;
}

export interface ClassroomRoundRevealItem {
    userId: string;
    userName: string;
    userRole: string;
    answerIndex: number;
    isCorrect: boolean;
    points: number;
    timeSpentMs: number;
    timedOut: boolean;
}

export interface ClassroomRoundReveal {
    questionIndex: number;
    correctAnswer: number;
    optionCounts: number[];
    results: ClassroomRoundRevealItem[];
}

export interface ClassroomRoomState {
    pin: string;
    hostId: string;
    hostName: string;
    hostRole: string;
    mode: ClassroomMode;
    hostParticipates: boolean;
    questionTimeSec: number;
    quizId: string;
    quizTitle: string;
    totalQuestions: number;
    gameState: ClassroomGameState;
    currentQuestionIndex: number;
    questionStartedAt: string | null;
    serverNow: string;
    currentTurnUserId: string;
    turnOrder: string[];
    players: ClassroomPlayer[];
    submittedUserIds: string[];
    submittedCount: number;
    eligibleCount: number;
    currentQuestion: ClassroomQuestionDTO | null;
    lastTurnResult: ClassroomTurnResult | null;
    roundReveal: ClassroomRoundReveal | null;
    expiresAt?: string | null;
    version: number;
}

export interface ClassroomLobbySummary {
    pin: string;
    hostName: string;
    hostRole: string;
    mode: ClassroomMode;
    quizTitle: string;
    totalQuestions: number;
    gameState: ClassroomGameState;
    playerCount: number;
    expiresAt?: string | null;
}

declare global {
    interface Window {
        __pendingChallengeCallback?: (quizId: string, quizTitle: string) => void;
        __pendingAsyncChallengeCallback?: (quizId: string, quizTitle: string) => void;
    }
}


