import { Attempt } from '../models/Attempt.js';
import { User } from '../models/User.js';
import { Quiz } from '../models/Quiz.js';
import { Tournament } from '../models/Tournament.js';
import { QuestionPoolProgress } from '../models/QuestionPoolProgress.js';
import { SkillTrack } from '../models/SkillTrack.js';
import { SkillTrackProgress } from '../models/SkillTrackProgress.js';
import { updateSkillTrackProgress } from '../services/progressService.js';
import { syncClanXp } from '../utils/xpSync.js';

import { checkAndUnlockBadges } from './badgeNodeController.js';
import { evaluateAndAwardBadges } from '../services/badgeService.js';
import { evaluateTextAnswer } from '../utils/textSimilarity.js';
import { sendQuizResultEmail } from '../services/emailService.js';
import { evaluateOpenAnswerWithAI } from './aiController.js';
import { createAndSendNotification } from './notificationController.js';
import { emitRealtimeBackground } from '../utils/realtimeBroadcast.js';
import { runInBackground } from '../utils/vercelUtils.js';

const normalizeAttemptPayload = (attemptData, user) => {
    const normalized = { ...attemptData };

    if (!normalized.attemptId) {
        normalized.attemptId = `${normalized.userId || 'guest'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    if (typeof normalized.userName !== 'string' || normalized.userName.trim() === '') {
        normalized.userName = user?.name || 'Unknown User';
    }

    if (typeof normalized.userEmail !== 'string' || normalized.userEmail.trim() === '') {
        normalized.userEmail = user?.email || 'unknown@example.com';
    }

    normalized.timeTaken = Number.isFinite(normalized.timeTaken) ? normalized.timeTaken : 0;
    normalized.totalQuestions = Number.isFinite(normalized.totalQuestions) ? normalized.totalQuestions : 0;
    normalized.score = Number.isFinite(normalized.score) ? normalized.score : 0;
    normalized.percentage = Number.isFinite(normalized.percentage) ? normalized.percentage : 0;

    if (!normalized.answers || typeof normalized.answers !== 'object') {
        normalized.answers = {};
    }

    if (!Array.isArray(normalized.powerUpsUsed)) {
        normalized.powerUpsUsed = [];
    }

    if (normalized.telemetry && typeof normalized.telemetry === 'object') {
        normalized.telemetry = {
            tabSwitches: Number(normalized.telemetry.tabSwitches) || 0,
            focusLossCount: Number(normalized.telemetry.focusLossCount) || 0,
            copyPasteAttempts: Number(normalized.telemetry.copyPasteAttempts) || 0,
            timePerQuestion: normalized.telemetry.timePerQuestion || {},
            events: Array.isArray(normalized.telemetry.events) ? normalized.telemetry.events : [],
            integrityScore: Number.isFinite(normalized.telemetry.integrityScore) ? normalized.telemetry.integrityScore : 100
        };
    }

    return normalized;
};

export const saveAttempt = async (req, res) => {
  try {
        const attemptData = req.body || {};
        const { userId } = attemptData;

        if (!userId || !attemptData.quizId || !attemptData.quizTitle) {
            return res.status(400).json({ message: 'Missing required attempt fields: userId, quizId, or quizTitle' });
        }

    // Fetch user and quiz in parallel to cut submission latency
    const [user, quiz] = await Promise.all([
      User.findOne({ userId }),
      Quiz.findOne({ id: attemptData.quizId }).lean()
    ]);
    const normalizedAttempt = normalizeAttemptPayload(attemptData, user);
    const powerUpsUsed = normalizedAttempt.powerUpsUsed || [];

    if (user && powerUpsUsed.length > 0) {
      const counts = new Map();
      (user.powerUps || []).forEach(p => counts.set(p.type, p.quantity || 0));

      for (const type of powerUpsUsed) {
        const remain = counts.get(type) || 0;
        if (remain <= 0) {
          return res.status(400).json({ message: `Insufficient power-up: ${type}` });
        }
        counts.set(type, remain - 1);
      }

      // Decremented counts will be persisted together with XP/score in the single user.save() below
      user.powerUps = (user.powerUps || []).map(p => ({
        ...p,
        quantity: counts.get(p.type) ?? p.quantity
      }));
    }

        const passingThreshold = quiz?.passingScore ?? 70;

        // Server-side AI grading safety net + fallback-to-admin review detection
        const resolvedQuestions = Array.isArray(normalizedAttempt.attemptQuestions) && normalizedAttempt.attemptQuestions.length > 0
            ? normalizedAttempt.attemptQuestions
            : (quiz?.questions || []);

        let hasAdminFallbackQuestion = normalizedAttempt.reviewStatus === 'pending';
        const feedbackMap = (normalizedAttempt.feedback && typeof normalizedAttempt.feedback === 'object')
            ? { ...normalizedAttempt.feedback }
            : {};

        if (resolvedQuestions.length > 0 && normalizedAttempt.answers && typeof normalizedAttempt.answers === 'object') {
            let needsScoreRecalc = false;

            await Promise.all(resolvedQuestions.map(async (q, idx) => {
                const isOpenQuestion = q?.type === 'text' || q?.isCompiler || q?.type === 'compiler';
                if (!isOpenQuestion) return;

                const ansEntry = normalizedAttempt.answers[idx] ?? normalizedAttempt.answers[String(idx)] ?? normalizedAttempt.answers[q.id];
                const rawSelected = (typeof ansEntry === 'object' && ansEntry !== null && 'selected' in ansEntry)
                    ? ansEntry.selected
                    : ansEntry;
                const cleanText = String(rawSelected ?? '').trim();

                if (typeof ansEntry === 'object' && ansEntry !== null) {
                    if (ansEntry.pendingAdminReview) {
                        hasAdminFallbackQuestion = true;
                        return;
                    }
                    if (ansEntry.aiReviewed) {
                        if (ansEntry.aiFeedback && !feedbackMap[idx]) {
                            feedbackMap[idx] = ansEntry.aiFeedback;
                        }
                        return;
                    }
                }

                // If student answered an open question that wasn't AI-reviewed yet, grade it now
                if (!cleanText) return;

                const aiRes = await evaluateOpenAnswerWithAI({
                    question: q.question || q.text || '',
                    studentAnswer: cleanText,
                    correctAnswer: q.correctAnswer,
                    referenceCode: q.compilerConfig?.referenceCode || '',
                    explanation: q.explanation || '',
                    type: (q.isCompiler || q.type === 'compiler') ? 'compiler' : 'text',
                    codeLanguage: q.compilerConfig?.language || '',
                    points: q.points || 1
                });

                if (aiRes.aiSuccess) {
                    normalizedAttempt.answers[idx] = {
                        ...(typeof ansEntry === 'object' && ansEntry !== null ? ansEntry : {}),
                        selected: rawSelected,
                        isCorrect: aiRes.isCorrect,
                        awardedPoints: aiRes.awardedPoints,
                        matchPercentage: aiRes.percentage,
                        aiReviewed: true,
                        aiFeedback: aiRes.feedback,
                        type: q.type || (q.isCompiler ? 'compiler' : 'text')
                    };
                    if (aiRes.feedback) {
                        feedbackMap[idx] = aiRes.feedback;
                    }
                    needsScoreRecalc = true;
                } else {
                    hasAdminFallbackQuestion = true;
                    normalizedAttempt.answers[idx] = {
                        ...(typeof ansEntry === 'object' && ansEntry !== null ? ansEntry : {}),
                        selected: rawSelected,
                        isCorrect: false,
                        pendingAdminReview: true,
                        type: q.type || (q.isCompiler ? 'compiler' : 'text')
                    };
                    needsScoreRecalc = true;
                }
            }));

            if (needsScoreRecalc) {
                let recalculatedScore = 0;
                const totalPts = resolvedQuestions.reduce((sum, q) => sum + (Number(q?.points) || 1), 0);
                resolvedQuestions.forEach((q, idx) => {
                    const entry = normalizedAttempt.answers[idx] ?? normalizedAttempt.answers[String(idx)];
                    const maxQPoints = Number(q?.points) || 1;
                    if (typeof entry === 'object' && entry !== null) {
                        if (typeof entry.awardedPoints === 'number') {
                            recalculatedScore += Math.max(0, Math.min(maxQPoints, entry.awardedPoints));
                        } else if (entry.isCorrect) {
                            recalculatedScore += maxQPoints;
                        }
                    }
                });
                normalizedAttempt.score = recalculatedScore;
                normalizedAttempt.percentage = totalPts > 0 ? Math.round((recalculatedScore / totalPts) * 100) : 0;
            }
        }

        normalizedAttempt.feedback = feedbackMap;
        normalizedAttempt.reviewStatus = hasAdminFallbackQuestion ? 'pending' : 'completed';
        normalizedAttempt.passed = normalizedAttempt.percentage >= passingThreshold;

        // Check if quiz is in Question Pool mode and update seen question progress
        const isPool = Boolean(
          quiz && (
            quiz.isQuestionPool ||
            quiz.quizType === 'pool' ||
            (quiz.questionsPerAttempt && quiz.questionsPerAttempt < (quiz.questions?.length || 0))
          )
        );

        if (isPool && userId) {
          normalizedAttempt.isQuestionPool = true;
          let poolProgressDoc = await QuestionPoolProgress.findOne({ userId, quizId: normalizedAttempt.quizId });
          if (!poolProgressDoc) {
            poolProgressDoc = new QuestionPoolProgress({
              userId,
              quizId: normalizedAttempt.quizId,
              seenQuestionIds: [],
              completedCycles: 0
            });
          }

          let takenQuestionIds = normalizedAttempt.questionIds || [];
          if (!Array.isArray(takenQuestionIds) || takenQuestionIds.length === 0) {
            takenQuestionIds = Object.keys(normalizedAttempt.answers || {});
          }

          const existingSeenSet = new Set((poolProgressDoc.seenQuestionIds || []).map(id => String(id)));
          takenQuestionIds.forEach(id => existingSeenSet.add(String(id)));

          const totalPoolCount = quiz.questions?.length || 0;
          let justCompleted = false;

          // If user has seen all questions in the pool (100% completion milestone)
          if (totalPoolCount > 0 && existingSeenSet.size >= totalPoolCount) {
            justCompleted = true;
            poolProgressDoc.completedCycles = (poolProgressDoc.completedCycles || 0) + 1;
            poolProgressDoc.seenQuestionIds = []; // reset for fresh next cycle
          } else {
            poolProgressDoc.seenQuestionIds = Array.from(existingSeenSet);
          }
          poolProgressDoc.lastAttemptAt = new Date();
          await poolProgressDoc.save();

          normalizedAttempt.poolProgress = {
            seenCount: justCompleted ? totalPoolCount : existingSeenSet.size,
            totalCount: totalPoolCount,
            remainingCount: justCompleted ? 0 : Math.max(0, totalPoolCount - existingSeenSet.size),
            percentage: totalPoolCount > 0 ? (justCompleted ? 100 : Math.round((existingSeenSet.size / totalPoolCount) * 100)) : 0,
            cycle: poolProgressDoc.completedCycles || 0,
            justCompletedPool: justCompleted
          };
        }

        let newAttempt;
        try {
            newAttempt = new Attempt(normalizedAttempt);
            await newAttempt.save();

            if (newAttempt.reviewStatus === 'pending') {
                runInBackground(
                    createAndSendNotification(req.app, {
                        recipientId: 'all',
                        recipientRole: 'admin',
                        senderId: userId,
                        senderName: normalizedAttempt.userName || userId,
                        type: 'review_pending',
                        title: `Manual Answer Review Needed: ${normalizedAttempt.quizTitle}`,
                        message: `${normalizedAttempt.userName || 'A student'} submitted "${normalizedAttempt.quizTitle}" and AI grading was unavailable. Please review their written answer.`,
                        link: '/admin?tab=reviews',
                        skipEmail: true,
                        metadata: { attemptId: newAttempt.attemptId, quizId: newAttempt.quizId, userId }
                    }),
                    'attempt-pending-review-notification'
                );
            }

            // Synchronize tournament attempt if tournamentId is provided
            if (normalizedAttempt.tournamentId) {
                try {
                    await Tournament.findOneAndUpdate(
                        { tournamentId: normalizedAttempt.tournamentId, 'participants.userId': userId },
                        {
                            $set: {
                                'participants.$.attemptId': newAttempt.attemptId,
                                'participants.$.score': newAttempt.score,
                                'participants.$.percentage': newAttempt.percentage,
                                'participants.$.timeTaken': newAttempt.timeTaken,
                                'participants.$.submittedAt': new Date(),
                                'participants.$.status': 'approved'
                            }
                        }
                    );
                    const submittedPayload = {
                        tournamentId: normalizedAttempt.tournamentId,
                        userId,
                        userName: normalizedAttempt.userName,
                        score: newAttempt.score,
                        percentage: newAttempt.percentage,
                        timeTaken: newAttempt.timeTaken,
                        submittedAt: new Date()
                    };
                    emitRealtimeBackground(`tournament_admin:${normalizedAttempt.tournamentId}`, 'tournament_student_submitted', submittedPayload);
                    const io = req.app.get('io');
                    if (io) {
                        io.to(`tournament_admin_${normalizedAttempt.tournamentId}`).emit('tournament_student_submitted', submittedPayload);
                    }
                } catch (tournErr) {
                    console.error('Failed to sync tournament attempt:', tournErr);
                }
            }
        } catch (saveError) {
            // Gracefully handle duplicate submission retries using the same attemptId.
            if (saveError?.code === 11000 && saveError?.keyPattern?.attemptId) {
                const existingAttempt = await Attempt.findOne({ attemptId: normalizedAttempt.attemptId }).lean();
                if (existingAttempt) {
                    return res.status(200).json({ ...existingAttempt, duplicate: true, newBadges: [] });
                }
            }
            if (saveError?.name === 'ValidationError') {
                return res.status(400).json({ message: 'Invalid attempt payload', error: saveError.message });
            }
            throw saveError;
        }

    // UPDATE USER STATS & REWARDS (Admins do not compete on student leaderboards)
    const isAdminUser = user?.role === 'admin' || user?.isAdmin === true;
    if (user) {
        user.totalAttempts = (user.totalAttempts || 0) + 1;
        if (!isAdminUser) {
            user.totalScore = (user.totalScore || 0) + (normalizedAttempt.score || 0);
        }
        user.totalTime = (user.totalTime || 0) + (normalizedAttempt.timeTaken || 0);
        
        if (quiz) {
            // Coins logic
            const baseCoins = quiz.coinsReward || 10;
            // Award coins if passed, or maybe partial? 
            // For now, let's award base coins if passed, plus small amount for participation
            if (normalizedAttempt.passed) {
                const coinsEarned = baseCoins + Math.floor((normalizedAttempt.score / 10)); // Example bonus
                user.coins = (user.coins || 0) + coinsEarned;
            } else {
                 user.coins = (user.coins || 0) + 2; // Participation coins
            }

            // XP Logic
            const baseXp = quiz.xpReward || 50;
            let xpEarned = 0;
             if (normalizedAttempt.passed) {
                xpEarned = baseXp;
            } else {
                xpEarned = 10; // Participation XP
            }
            user.xp = (user.xp || 0) + xpEarned;

            if (user.clanId) {
                runInBackground(
                    syncClanXp(userId, xpEarned, user.clanId),
                    `sync-clan-xp:${user.clanId}`
                );
            }
        } else {
            // Default fallbacks if quiz not found
            user.xp = (user.xp || 0) + 10;
            user.coins = (user.coins || 0) + 2;
        }

        // Level Up Logic (Simple: Level = 1 + floor(XP / 1000))
        user.level = 1 + Math.floor((user.xp || 0) / 1000);
        
        await user.save();

        // Evaluate achievement badges and roadmap progress in parallel to reduce submit latency
        const [badgeResult] = await Promise.all([
            evaluateAndAwardBadges(userId, { attempt: normalizedAttempt }).catch(err => {
                console.error('Badge evaluation error during quiz submission:', err);
                return { newlyUnlocked: [], user };
            }),
            normalizedAttempt.passed
                ? updateRoadmapProgress(userId, normalizedAttempt.quizId).catch(err => {
                    console.error('Roadmap progress sync error:', err);
                })
                : Promise.resolve()
        ]);

        const freshUser = badgeResult?.user || user.toObject();
        const newlyUnlocked = badgeResult?.newlyUnlocked || [];

        res.status(201).json({
            ...newAttempt.toObject(),
            newBadges: newlyUnlocked,
            user: freshUser
        });

        return; // Early return — response already sent
    }

    res.status(201).json({ ...newAttempt.toObject(), newBadges: [] });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const getPendingReviews = async (req, res) => {
    try {
        const pendingAttempts = await Attempt.find({ reviewStatus: 'pending' })
            .sort({ completedAt: -1 })
            .lean();
        res.json(pendingAttempts);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching pending reviews', error: error.message });
    }
};

export const submitReview = async (req, res) => {
    try {
        const { attemptId } = req.params;
        const { feedback, scoreAdjustment, questionScores } = req.body || {};

        const attempt = await Attempt.findOne({ attemptId });
        if (!attempt) {
            return res.status(404).json({ message: 'Attempt not found' });
        }

        const wasPassedBefore = Boolean(attempt.passed);
        const previousScore = Number(attempt.score) || 0;

        const mergedFeedback = {
            ...(attempt.feedback && typeof attempt.feedback === 'object' ? attempt.feedback : {}),
            ...(feedback && typeof feedback === 'object' ? feedback : {})
        };
        attempt.feedback = mergedFeedback;
        attempt.reviewStatus = 'reviewed';

        const quiz = await Quiz.findOne({ id: attempt.quizId }).lean();
        const questionsList = Array.isArray(attempt.attemptQuestions) && attempt.attemptQuestions.length > 0
            ? attempt.attemptQuestions
            : (quiz?.questions || []);

        const updatedAnswers = { ...(attempt.answers || {}) };
        if (questionScores && typeof questionScores === 'object' && questionsList.length > 0) {
            questionsList.forEach((q, idx) => {
                const maxPts = Number(q?.points) || 1;
                const rawAwarded = questionScores[idx] ?? questionScores[String(idx)] ?? questionScores[q.id];
                if (rawAwarded !== undefined) {
                    const clampedPts = Math.max(0, Math.min(maxPts, Number(rawAwarded) || 0));
                    const prevEntry = updatedAnswers[idx] ?? updatedAnswers[String(idx)];
                    const selectedVal = (typeof prevEntry === 'object' && prevEntry !== null && 'selected' in prevEntry)
                        ? prevEntry.selected
                        : prevEntry;
                    const fbText = mergedFeedback[idx] ?? mergedFeedback[q.id] ?? '';
                    updatedAnswers[idx] = {
                        ...(typeof prevEntry === 'object' && prevEntry !== null ? prevEntry : {}),
                        selected: selectedVal,
                        awardedPoints: clampedPts,
                        isCorrect: clampedPts >= maxPts * 0.7,
                        pendingAdminReview: false,
                        adminReviewed: true,
                        aiFeedback: fbText || undefined,
                        type: q?.type || (q?.isCompiler ? 'compiler' : 'text')
                    };
                }
            });

            let recalc = 0;
            questionsList.forEach((q, idx) => {
                const maxPts = Number(q?.points) || 1;
                const entry = updatedAnswers[idx] ?? updatedAnswers[String(idx)];
                if (typeof entry === 'object' && entry !== null) {
                    if (typeof entry.awardedPoints === 'number') {
                        recalc += Math.max(0, Math.min(maxPts, entry.awardedPoints));
                    } else if (entry.isCorrect) {
                        recalc += maxPts;
                    }
                }
            });
            attempt.score = recalc;
        } else if (scoreAdjustment !== undefined) {
            attempt.score = Math.max(0, previousScore + (Number(scoreAdjustment) || 0));
        } else if (req.body?.finalScore !== undefined) {
            attempt.score = Math.max(0, Number(req.body.finalScore) || 0);
        }

        attempt.answers = updatedAnswers;
        attempt.markModified('answers');
        attempt.markModified('feedback');

        const totalPoints = questionsList.reduce((sum, q) => sum + (Number(q?.points) || 1), 0);
        if (totalPoints > 0) {
            attempt.percentage = Math.min(100, Math.round((attempt.score / totalPoints) * 100));
        }
        const passingScore = quiz?.passingScore ?? 70;
        attempt.passed = attempt.percentage >= passingScore;

        await attempt.save();

        // Sync student score & reward delta if Admin review increased their score or flipped Passed
        const scoreDelta = attempt.score - previousScore;
        if (attempt.userId) {
            const student = await User.findOne({ userId: attempt.userId });
            if (student) {
                if (scoreDelta > 0 && student.role !== 'admin') {
                    student.totalScore = (student.totalScore || 0) + scoreDelta;
                }
                if (!wasPassedBefore && attempt.passed && quiz) {
                    const extraXp = Math.max(0, (quiz.xpReward || 50) - 10);
                    const extraCoins = Math.max(0, (quiz.coinsReward || 10) - 2);
                    student.xp = (student.xp || 0) + extraXp;
                    student.coins = (student.coins || 0) + extraCoins;
                    student.level = 1 + Math.floor((student.xp || 0) / 1000);
                }
                await student.save();
            }

            createAndSendNotification(req.app, {
                recipientId: attempt.userId,
                recipientRole: 'student',
                senderId: req.user?.userId || 'admin',
                senderName: req.user?.name || 'Administrator',
                type: attempt.passed ? 'request_approved' : 'system',
                title: `Quiz Review Complete: ${attempt.quizTitle}`,
                message: `Your written response in "${attempt.quizTitle}" was reviewed! Final score: ${attempt.percentage}% (${attempt.score} pts).`,
                link: `/attempts/${encodeURIComponent(attempt.attemptId)}/inspect`,
                skipEmail: true,
                metadata: { attemptId: attempt.attemptId, quizId: attempt.quizId }
            }).catch(() => {});
        }

        res.json(attempt);
    } catch (error) {
        res.status(500).json({ message: 'Error submitting review', error: error.message });
    }
};

/**
 * GET /api/attempts/:attemptId/details
 * Retrieve complete attempt breakdown with question text, student's chosen answer, correct answer, and explanation
 */
export const getAttemptDetails = async (req, res) => {
  try {
    const { attemptId } = req.params;
    const attempt = await Attempt.findOne({
      $or: [{ attemptId }, ...(attemptId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: attemptId }] : [])]
    }).lean();

    if (!attempt) {
      return res.status(404).json({ success: false, message: 'Attempt not found' });
    }

    const caller = req.user;
    const isStaff = Boolean(caller && (caller.role === 'admin' || caller.role === 'teacher' || caller.isAdmin === true));
    const isOwner = Boolean(caller && String(attempt.userId) === String(caller.userId));
    if (!isStaff && !isOwner) {
      return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to inspect this attempt' });
    }

    // Find the quiz to populate questions & explanations
    let quiz = await Quiz.findOne({ id: attempt.quizId }).lean();
    if (!quiz) {
      quiz = await Quiz.findById(attempt.quizId).lean().catch(() => null);
    }
    if (!quiz && attempt.quizTitle) {
      quiz = await Quiz.findOne({ title: attempt.quizTitle }).lean().catch(() => null);
    }

    const allQuizQuestions = quiz?.questions || [];
    let quizQuestions = attempt.attemptQuestions;

    // If attemptQuestions is not directly cached on attempt, filter all questions accurately for pool/subset attempts
    if (!Array.isArray(quizQuestions) || quizQuestions.length === 0) {
      if (Array.isArray(attempt.questionIds) && attempt.questionIds.length > 0) {
        const idSet = new Set(attempt.questionIds.map(id => String(id)));
        const matched = attempt.questionIds
          .map(id => allQuizQuestions.find(q => String(q.id) === String(id)))
          .filter(Boolean);
        if (matched.length > 0) {
          quizQuestions = matched;
        } else {
          quizQuestions = allQuizQuestions.filter(q => idSet.has(String(q.id)));
        }
      } else if (
        attempt.isQuestionPool ||
        quiz?.isQuestionPool ||
        quiz?.quizType === 'pool' ||
        (attempt.totalQuestions && attempt.totalQuestions < allQuizQuestions.length)
      ) {
        const answerKeys = Object.keys(attempt.answers || {});
        // Check if answer keys match question IDs
        const matchedById = allQuizQuestions.filter(q => answerKeys.includes(String(q.id)));

        if (matchedById.length > 0) {
          quizQuestions = matchedById;
        } else {
          // Check if answer keys are 0-based indices or if totalQuestions defines the subset size
          const numericKeys = answerKeys.map(k => Number(k)).filter(n => !isNaN(n));
          const maxIndex = numericKeys.length > 0 ? Math.max(...numericKeys) : -1;

          if (attempt.totalQuestions && allQuizQuestions.length > attempt.totalQuestions && maxIndex < attempt.totalQuestions) {
            quizQuestions = allQuizQuestions.slice(0, attempt.totalQuestions);
          } else if (answerKeys.length > 0 && answerKeys.length < allQuizQuestions.length) {
            quizQuestions = allQuizQuestions.slice(0, answerKeys.length);
          } else {
            quizQuestions = allQuizQuestions;
          }
        }
      } else {
        quizQuestions = allQuizQuestions;
      }
    }

    // Map each question with student's answer evaluation (with synthetic fallback if quiz was archived/changed)
    let questionsBreakdown = (quizQuestions || []).map((q, idx) => {
      const userAnsObj = attempt.answers?.[idx] ?? attempt.answers?.[String(idx)] ?? attempt.answers?.[q.id] ?? attempt.answers?.[String(q.id)];
      let selected = undefined;
      let isCorrect = false;
      const isAnswered = userAnsObj !== undefined && userAnsObj !== null && userAnsObj !== '';

      if (typeof userAnsObj === 'object' && userAnsObj !== null) {
        selected = userAnsObj.selected;
        if (typeof userAnsObj.isCorrect === 'boolean') {
          isCorrect = userAnsObj.isCorrect;
        } else {
          isCorrect = selected !== undefined && selected !== null && (
            Number(selected) === Number(q.correctAnswer) ||
            (Array.isArray(q.options) && typeof q.correctAnswer === 'number' && q.options[q.correctAnswer] === selected) ||
            (q.type === 'text' ? evaluateTextAnswer(selected, q.correctAnswer, 0.70).isPassed : String(selected).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase())
          );
        }
      } else {
        selected = userAnsObj;
        isCorrect = selected !== undefined && selected !== null && (
          Number(selected) === Number(q.correctAnswer) ||
          (Array.isArray(q.options) && typeof q.correctAnswer === 'number' && q.options[q.correctAnswer] === selected) ||
          (q.type === 'text' ? evaluateTextAnswer(selected, q.correctAnswer, 0.70).isPassed : String(selected).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase())
        );
      }

      return {
        questionId: q.id ?? idx + 1,
        questionIndex: idx,
        question: q.question,
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        explanation: q.explanation || '',
        points: q.points || 10,
        imageUrl: q.imageUrl || '',
        codeSnippet: q.codeSnippet || '',
        type: q.type || 'multiple-choice',
        studentAnswer: selected,
        isCorrect,
        isAnswered: isAnswered && selected !== undefined && selected !== null && selected !== ''
      };
    });

    if (questionsBreakdown.length === 0 && attempt.answers && typeof attempt.answers === 'object') {
      const answerEntries = attempt.answers instanceof Map
        ? Array.from(attempt.answers.entries())
        : Object.entries(attempt.answers);
      questionsBreakdown = answerEntries.map(([key, val], idx) => {
        const isObj = typeof val === 'object' && val !== null;
        const selected = isObj && 'selected' in val ? val.selected : val;
        const isCorrect = isObj && typeof val.isCorrect === 'boolean' ? val.isCorrect : false;
        const questionText = isObj && val.question ? String(val.question) : `Question ${idx + 1} (Archived / ID: ${key})`;
        return {
          questionId: key,
          questionIndex: idx,
          question: questionText,
          options: isObj && Array.isArray(val.options) ? val.options : [],
          correctAnswer: isObj && val.correctAnswer !== undefined ? val.correctAnswer : null,
          explanation: '',
          points: 1,
          imageUrl: '',
          codeSnippet: '',
          type: 'multiple-choice',
          studentAnswer: selected,
          isCorrect,
          isAnswered: selected !== undefined && selected !== null && selected !== ''
        };
      });
    }

    const correctCount = questionsBreakdown.filter(q => q.isCorrect).length;
    const wrongCount = questionsBreakdown.filter(q => !q.isCorrect && q.isAnswered).length;
    const unansweredCount = questionsBreakdown.filter(q => !q.isAnswered).length;

    res.json({
      success: true,
      attempt: {
        ...attempt,
        quizTitle: attempt.quizTitle || quiz?.title || 'Quiz',
        questionsBreakdown,
        summary: {
          total: questionsBreakdown.length,
          correct: correctCount,
          wrong: wrongCount,
          unanswered: unansweredCount,
          percentage: attempt.percentage,
          score: attempt.score,
          passed: attempt.passed,
          timeTaken: attempt.timeTaken
        }
      }
    });
  } catch (error) {
    console.error('❌ Error fetching attempt details:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch attempt details', error: error.message });
  }
};

/**
 * Update Roadmap Progress based on quiz completion.
 * A module is marked complete only when:
 * 1. ALL linked quizzes are passed by the user
 * 2. ALL sub-modules are completed (if the module has any)
 * 
 * @param {string} userId - The user's ID
 * @param {string} quizId - The quiz ID that was just completed
 */
const updateRoadmapProgress = async (userId, quizId) => {
    try {
        // Find tracks containing this quiz
        const tracks = await SkillTrack.find({
            $or: [
                { "modules.quizIds": quizId },
                { "modules.quizId": quizId }
            ]
        });

        for (const track of tracks) {
            let progress = await SkillTrackProgress.findOne({ userId, trackId: track.trackId });
            
            // Initialize progress if user hasn't started the track (lazy init)
            if (!progress) {
                 const rootNodes = track.modules.filter(m => !m.prerequisites || m.prerequisites.length === 0).map(m => m.moduleId);
                 progress = new SkillTrackProgress({ 
                     userId, 
                     trackId: track.trackId, 
                     completedModules: [], 
                     unlockedModules: rootNodes,
                     completedSubModules: []
                 });
            }

            let progressChanged = false;

            // Find ALL modules in this track, because completing a quiz might affect a previous module if logic was skipped
            // But efficiently, we only care about modules that include this quiz or are currently 'in progress'
            // For robustness, let's check ALL modules that contain this quiz ID
            const relevantModules = track.modules.filter(m => 
                (m.quizIds && m.quizIds.includes(quizId)) || m.quizId === quizId
            );

            for (const mod of relevantModules) {
                // If already completed, skip
                if (progress.completedModules.includes(mod.moduleId)) continue;

                // === CHECK 1: Quiz Completion ===
                const allQuizIds = new Set(mod.quizIds || []);
                if (mod.quizId) allQuizIds.add(mod.quizId);
                const uniqueQuizIds = Array.from(allQuizIds);

                let allQuizzesPassed = true;
                // Module completion requires 70% minimum on ALL quizzes
                const MODULE_PASSING_THRESHOLD = 70;
                
                if (uniqueQuizIds.length > 0) {
                    // Count how many of these quizzes have at least 70% score
                    const passedAttempts = await Attempt.find({
                        userId,
                        quizId: { $in: uniqueQuizIds },
                        percentage: { $gte: MODULE_PASSING_THRESHOLD }
                    }).select('quizId percentage').lean();
                    
                    const passedQuizIds = new Set(passedAttempts.map(a => a.quizId));
                    allQuizzesPassed = uniqueQuizIds.every(id => passedQuizIds.has(id));
                }

                // === CHECK 2: Sub-Module Completion ===
                // Important: If a module has NO sub-modules, this is trivially true.
                let allSubModulesCompleted = true;
                if (mod.subModules && mod.subModules.length > 0) {
                    const completedSubModules = progress.completedSubModules || [];
                    // Check if *every* sub-module's ID exists in the completed list key format
                    allSubModulesCompleted = mod.subModules.every(subMod => {
                         // The key stored is likely "moduleId:subId"
                         return completedSubModules.includes(`${mod.moduleId}:${subMod.id}`);
                    });
                }

                // === Mark Complete Only If Both Conditions Met ===
                if (allQuizzesPassed && allSubModulesCompleted) {
                    console.log(`🎓 Module Completed: ${mod.title} (${mod.moduleId})`);
                    
                    progress.completedModules.push(mod.moduleId);
                    progressChanged = true;
                }
            }
            
            // The service handles unlocking next modules and syncing to User model
            if (progressChanged) {
                // Pass the UPDATED list of completed modules. The service will calculate unlocks based on this.
                // We pass 'null' for unlockedModules so the service recalculates/appends correctly or we pass the current one?
                // The service logic for `updateSkillTrackProgress` (checked in Step 51) appends unlocks if new modules are completed.
                // It's safer to pass the CURRENT unlockedModules (or null if we trust it to pull existing)
                // Actually, let's let the service do its job. We pass the new completed list.
                await updateSkillTrackProgress(userId, track.trackId, progress.completedModules, progress.unlockedModules);
            }
        }
    } catch (error) {
        console.error('Error updating roadmap progress:', error);
    }
};


export const emailQuizResult = async (req, res) => {
    try {
        const { email, name, quizTitle, score, totalQuestions, percentage, passed, timeTaken } = req.body;
        const targetEmail = email || req.user?.email;
        const targetName = name || req.user?.name;

        if (!targetEmail) {
            return res.status(400).json({ success: false, message: "Email address is required" });
        }

        const mailResult = await sendQuizResultEmail({
            email: targetEmail,
            name: targetName,
            quizTitle,
            score,
            totalQuestions,
            percentage,
            passed,
            timeTaken
        });

        res.json({
            success: true,
            message: `Scorecard dispatched to ${targetEmail}`,
            previewUrl: mailResult.previewUrl || undefined
        });
    } catch (error) {
        console.error("Error dispatching quiz result email:", error);
        res.status(500).json({ success: false, message: "Failed to send scorecard email", error: error.message });
    }
};
