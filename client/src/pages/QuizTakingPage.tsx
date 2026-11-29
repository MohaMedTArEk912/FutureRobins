import React, { useRef, useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import QuizTaking from '../components/QuizTaking';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { api } from '../lib/api';
import type { AttemptData } from '../lib/api';
import type { Quiz, QuizResult, PoolProgressData, Badge } from '../types';
import { calculateLevel } from '../lib/gamification';
import { saveAttemptWithOfflineFallback, initOfflineSyncListener } from '../lib/offlineSync';
import { navigateBackSafely } from '../lib/navigation';

const QuizTakingPage: React.FC = () => {
    const { quizId: encodedQuizId } = useParams<{ quizId: string }>();
    const [searchParams] = useSearchParams();
    const { availableQuizzes, userWithRank, refreshData } = useData();
    const { currentUser, updateUser } = useAuth();
    const { showNotification } = useNotification();
    const navigate = useNavigate();
    const location = useLocation();

    // Decode the quiz ID to handle special characters
    const quizId = encodedQuizId ? decodeURIComponent(encodedQuizId) : '';
    const tournamentId = searchParams.get('tournamentId') || (quizId.startsWith('tournament-') ? quizId.replace('tournament-', '') : null);

    // Find base quiz from cache/DataContext
    const baseQuiz = availableQuizzes.find(q => q.id === quizId || q._id === quizId);

    // Background offline attempt sync listener
    useEffect(() => {
        const cleanup = initOfflineSyncListener((count) => {
            showNotification('success', `Connection restored! ${count} offline quiz attempt(s) synced.`);
            refreshData();
        });
        return cleanup;
    }, [showNotification, refreshData]);

    // Guard: Check if quiz belongs to a locked road
    useEffect(() => {
        if (baseQuiz?.subjectId && currentUser && currentUser.role !== 'admin' && currentUser.role !== 'teacher') {
            const unlocked = (currentUser.unlockedTracks || []).map(id => id.toString());
            const primary = currentUser.primaryTrackId?.toString();
            const isAllowed = unlocked.includes(baseQuiz.subjectId.toString()) || primary === baseQuiz.subjectId.toString();
            if (!isAllowed) {
                showNotification('info', 'This quiz belongs to a locked track. Please request access from an administrator.');
                navigate('/', { replace: true });
            }
        }
    }, [baseQuiz, currentUser, navigate, showNotification]);

    // Dynamic session quiz (tailored questions for pool quizzes)
    const [sessionQuiz, setSessionQuiz] = useState<Quiz | null>(null);
    const [poolProgress, setPoolProgress] = useState<PoolProgressData | null>(null);
    const [isLoadingSession, setIsLoadingSession] = useState(true);

    useEffect(() => {
        let isMounted = true;

        const loadSession = async () => {
            if (!quizId) return;

            // Check if this is a tournament with an embedded custom quiz
            if (tournamentId) {
                try {
                    const tourn = await api.getTournament(tournamentId, currentUser?.userId);
                    if (tourn && tourn.quizMode === 'custom' && tourn.customQuiz?.questions?.length) {
                        const customQuizObj: Quiz = {
                            id: quizId,
                            title: tourn.customQuiz.title || tourn.name,
                            description: tourn.customQuiz.description || tourn.description || '',
                            category: 'Tournament',
                            difficulty: 'Medium',
                            timeLimit: (tourn.durationMinutes || tourn.customQuiz.timeLimit || 45),
                            passingScore: tourn.customQuiz.passingScore || 70,
                            icon: '🏆',
                            questions: tourn.customQuiz.questions.map((q, idx) => ({
                                id: typeof q.id === 'number' ? q.id : idx + 1,
                                part: 'Tournament',
                                question: q.text,
                                text: q.text,
                                type: (q.type as 'multiple-choice' | 'text' | 'code-output' | 'ordering' | 'matching') || 'multiple-choice',
                                options: q.options || [],
                                correctAnswer: q.correctAnswer,
                                explanation: q.explanation || '',
                                points: q.points || 10,
                                codeSnippet: q.codeSnippet,
                                orderingItems: q.orderingItems,
                                matchingPairs: q.matchingPairs,
                                imageUrl: q.imageUrl
                            }))
                        };
                        if (isMounted) {
                            setSessionQuiz(customQuizObj);
                            setIsLoadingSession(false);
                            return;
                        }
                    }
                } catch (tErr) {
                    console.warn('⚠️ Could not load custom tournament quiz:', tErr);
                }
            }

            const resolvedQuiz = baseQuiz || { id: quizId, title: 'Quiz', description: '', category: '', difficulty: 'Medium', timeLimit: 0, passingScore: 70, icon: '📝', questions: [] } as Quiz;
            const isPool = Boolean(
                resolvedQuiz.isQuestionPool ||
                resolvedQuiz.quizType === 'pool' ||
                (resolvedQuiz.questionsPerAttempt && resolvedQuiz.questionsPerAttempt < (resolvedQuiz.questions?.length || 0))
            );

            if (isPool) {
                try {
                    const sessionData = await api.getQuizSession(quizId, currentUser?.userId);
                    if (isMounted && sessionData && sessionData.quiz) {
                        setSessionQuiz(sessionData.quiz);
                        if (sessionData.isQuestionPool) {
                            setPoolProgress({
                                seenCount: sessionData.seenCount || 0,
                                totalCount: sessionData.totalPoolQuestions || sessionData.quiz.questions.length,
                                percentage: sessionData.poolCompletionPercentage || 0,
                                cycle: sessionData.completedCycles || 0,
                                remainingCount: sessionData.remainingCount
                            });
                        }
                    }
                } catch (err) {
                    console.warn('⚠️ Could not load remote pool session, using fallback:', err);
                    if (isMounted) {
                        setSessionQuiz(resolvedQuiz);
                    }
                } finally {
                    if (isMounted) setIsLoadingSession(false);
                }
            } else {
                if (isMounted) {
                    setSessionQuiz(resolvedQuiz);
                    setIsLoadingSession(false);
                }
            }
        };

        loadSession();

        return () => {
            isMounted = false;
        };
    }, [quizId, tournamentId, baseQuiz, currentUser?.userId]);

    // Background telemetry heartbeat for live tournament proctoring
    useEffect(() => {
        if (!tournamentId || !currentUser) return;
        const total = sessionQuiz?.questions?.length || 10;
        const interval = setInterval(() => {
            api.sendTournamentHeartbeat(tournamentId, {
                currentQuestion: 1,
                totalQuestions: total,
                status: 'answering'
            }, currentUser.userId);
        }, 12000);

        api.sendTournamentHeartbeat(tournamentId, {
            currentQuestion: 1,
            totalQuestions: total,
            status: 'answering'
        }, currentUser.userId);

        return () => clearInterval(interval);
    }, [tournamentId, currentUser, sessionQuiz]);

    const handlePowerUpUsed = (type: string) => {
        if (!currentUser) return;
        const dbType = type === 'time' ? 'time_freeze' : type;
        const list = [...(currentUser.powerUps || [])];
        const idx = list.findIndex(p => p.type === dbType);
        if (idx >= 0 && list[idx].quantity > 0) {
            list[idx] = { ...list[idx], quantity: list[idx].quantity - 1 };
            updateUser({ powerUps: list });
            api.usePowerUp(dbType, currentUser.userId).catch(console.error);
        }
    };

    const submittingRef = useRef(false);

    const handleComplete = async (result: QuizResult) => {
        const activeQuiz = sessionQuiz || baseQuiz;
        if (!currentUser || !activeQuiz) return;

        // Prevent duplicate submissions
        if (submittingRef.current) {
            console.log('⚠️ Submission already in progress, ignoring duplicate');
            return;
        }

        submittingRef.current = true;

        try {
            const resolvedQuizId = activeQuiz.id || activeQuiz._id || quizId || '';
            const isPool = Boolean(
                activeQuiz.isQuestionPool ||
                activeQuiz.quizType === 'pool' ||
                (activeQuiz.questionsPerAttempt && activeQuiz.questionsPerAttempt < (baseQuiz?.questions?.length || activeQuiz.questions.length))
            );

            const questionIds = activeQuiz.questions.map(q => q.id);

            const attempt: AttemptData = {
                attemptId: crypto.randomUUID(),
                userId: currentUser.userId,
                userName: currentUser.name,
                userEmail: currentUser.email,
                quizId: resolvedQuizId,
                quizTitle: activeQuiz.title,
                tournamentId: tournamentId || undefined,
                score: result.score,
                totalQuestions: result.totalQuestions,
                percentage: result.percentage,
                timeTaken: result.timeTaken || 0,
                answers: result.answers,
                reviewStatus: result.reviewStatus || 'completed',
                feedback: result.feedback || {},
                completedAt: new Date().toISOString(),
                passed: result.passed,
                powerUpsUsed: result.powerUpsUsed || [],
                isQuestionPool: isPool,
                questionIds: questionIds,
                attemptQuestions: activeQuiz.questions,
                telemetry: result.telemetry
            };

            // 1. Save Attempt (with offline queue fallback)
            const savedAttempt = await saveAttemptWithOfflineFallback(attempt);
            if (savedAttempt?.isOfflineQueued) {
                showNotification('info', 'Offline Mode: Attempt saved locally. It will auto-sync when online.');
            }

            // 2. Optimistic local state update for instant feedback
            const xpGained = result.passed ? (activeQuiz.xpReward ?? 50) : Math.floor((activeQuiz.xpReward ?? 50) * 0.1);
            const coinsGained = result.passed ? (activeQuiz.coinsReward ?? 10) : 0;
            const newXP = (currentUser.xp || 0) + xpGained;
            const newCoins = (currentUser.coins || 0) + coinsGained;

            const badgeBonusXp = (savedAttempt.newBadges || []).reduce((sum: number, b: Badge) => sum + (b.xpReward || 0), 0);
            const finalXP = (savedAttempt.user?.xp !== undefined) ? savedAttempt.user.xp : (newXP + badgeBonusXp);

            if (savedAttempt.user) {
                updateUser({
                    ...savedAttempt.user,
                    totalScore: (currentUser.totalScore || 0) + result.score,
                    totalAttempts: (currentUser.totalAttempts || 0) + 1,
                    totalTime: (currentUser.totalTime || 0) + (result.timeTaken || 0),
                    coins: (currentUser.coins || 0) + coinsGained
                });
            } else {
                const userUpdates = {
                    totalScore: (currentUser.totalScore || 0) + result.score,
                    totalAttempts: (currentUser.totalAttempts || 0) + 1,
                    totalTime: (currentUser.totalTime || 0) + (result.timeTaken || 0),
                    xp: finalXP,
                    level: calculateLevel(finalXP),
                    coins: newCoins,
                    badges: [
                        ...(currentUser.badges || []),
                        ...(savedAttempt.newBadges || [])
                    ],
                };
                updateUser(userUpdates);
            }

            // Attach authoritative server/AI score, reviewStatus, feedback, poolProgress, and badges
            const finalResult: QuizResult = {
                ...result,
                score: typeof savedAttempt?.score === 'number' ? savedAttempt.score : result.score,
                percentage: typeof savedAttempt?.percentage === 'number' ? savedAttempt.percentage : result.percentage,
                passed: typeof savedAttempt?.passed === 'boolean' ? savedAttempt.passed : result.passed,
                reviewStatus: savedAttempt?.reviewStatus || result.reviewStatus || 'completed',
                answers: savedAttempt?.answers || result.answers,
                feedback: (savedAttempt?.feedback as Record<string | number, string> | undefined) || result.feedback,
                isQuestionPool: isPool,
                poolProgress: savedAttempt.poolProgress || poolProgress || undefined,
                attemptQuestions: activeQuiz.questions,
                newBadges: savedAttempt.newBadges || []
            };

            if (finalResult.reviewStatus === 'pending') {
                showNotification(
                    'info',
                    'AI grading was unavailable for one or more written answers — sent to Admin for manual review!'
                );
            }

            // 3. If this was a tournament attempt and results are locked, navigate to tournament holding screen
            if (tournamentId) {
                try {
                    const tourn = await api.getTournament(tournamentId, currentUser.userId);
                    if (!tourn.resultsRevealed) {
                        navigate(`/tournaments?awaiting=${tournamentId}&attemptId=${savedAttempt?.attemptId || attempt.attemptId}`);
                        return;
                    }
                } catch (tErr) {
                    console.warn('Could not verify tournament results reveal status:', tErr);
                }
            }

            // Navigate to results IMMEDIATELY with attempt questions, pool progress, and new badges
            navigate('/results', {
                state: {
                    result: finalResult,
                    quizId: resolvedQuizId,
                    attemptQuestions: activeQuiz.questions,
                    poolProgress: savedAttempt.poolProgress || poolProgress || undefined,
                    tournamentId: tournamentId || undefined
                }
            });

            // 4. Background sync — refresh data without blocking the user
            Promise.all([
                api.verifySession(currentUser.userId).then(fresh => {
                    if (fresh.valid && fresh.user) updateUser(fresh.user);
                }),
                refreshData()
            ]).catch(err => console.error('Background sync error:', err));

        } catch (error) {
            console.error('Error submitting quiz:', error);
            submittingRef.current = false; // Reset on error to allow retry
        }
    };

    const activeQuiz = sessionQuiz || baseQuiz;

    if (isLoadingSession || !activeQuiz || !currentUser) {
        return (
            <div className="h-screen bg-transparent flex items-center justify-center text-gray-500">
                <div className="flex flex-col items-center gap-3">
                    <div className="w-8 h-8 border-4 border-teal-500/30 border-t-teal-600 rounded-full animate-spin" />
                    <span className="text-sm font-bold">Preparing Questions...</span>
                </div>
            </div>
        );
    }

    const mappedPowerUps = currentUser.powerUps?.map(p => ({
        ...p,
        type: p.type === 'time_freeze' ? 'time' : p.type
    })) || [];

    const handleBack = () => {
        const navState = location.state as { from?: string } | null;
        const fallbackPath =
            (typeof navState?.from === 'string' && navState.from.startsWith('/') ? navState.from : null) ||
            (tournamentId ? '/tournaments' : null) ||
            (activeQuiz?.subjectId ? `/?subject=${encodeURIComponent(activeQuiz.subjectId.toString())}` : '/');

        navigateBackSafely(navigate, fallbackPath);
    };

    return (
        <QuizTaking
            quiz={activeQuiz}
            user={userWithRank || currentUser}
            onComplete={handleComplete}
            onBack={handleBack}
            powerUps={mappedPowerUps}
            onPowerUpUsed={handlePowerUpUsed}
            onUserUpdate={(updates) => updateUser(updates)}
            poolProgress={poolProgress || undefined}
        />
    );
};

export default QuizTakingPage;
