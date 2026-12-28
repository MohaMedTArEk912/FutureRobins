import { Quiz } from '../models/Quiz.js';
import { QuestionPoolProgress } from '../models/QuestionPoolProgress.js';
import { createAndSendNotification } from './notificationController.js';
import { enforceQuizShuffleFlags, shuffleArray } from '../utils/shuffle.js';
import { runInBackground } from '../utils/vercelUtils.js';
import { readdir, readFile } from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

const QUIZ_LIST_CACHE_TTL_MS = 30_000;
const quizListCache = new Map();

export const invalidateQuizListCache = () => {
  quizListCache.clear();
};

const loadStaticQuizzes = async () => {
  const quizzesDir = path.join(process.cwd(), 'public', 'quizzes');

  try {
    const entries = await readdir(quizzesDir, { withFileTypes: true });
    const jsonFiles = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.json'));

    const quizzes = [];
    for (const entry of jsonFiles) {
      try {
        const filePath = path.join(quizzesDir, entry.name);
        const contents = await readFile(filePath, 'utf8');
        const parsed = JSON.parse(contents);

        if (Array.isArray(parsed)) {
          quizzes.push(...parsed);
        } else if (parsed && typeof parsed === 'object') {
          quizzes.push(parsed);
        }
      } catch (fileError) {
        console.warn(`⚠️ Failed to load fallback quiz file ${entry.name}:`, fileError.message);
      }
    }

    return quizzes;
  } catch (error) {
    console.warn('⚠️ Static quiz fallback is unavailable:', error.message);
    return [];
  }
};

/**
 * Sanitize and validate quiz questions
 * @param {Array} questions - Array of question objects
 * @param {string} quizId - Quiz ID for logging purposes
 * @returns {Array} Sanitized questions array
 */
export const sanitizeQuestions = (questions, quizId = 'unknown') => {
  if (!questions || !Array.isArray(questions)) {
    return [];
  }

  return questions.map((rawQuestion, index) => {
    const question = (rawQuestion && typeof rawQuestion === 'object') ? { ...rawQuestion } : {};

    // Support both 'question' and 'text' fields
    if (!question.question && question.text) {
      question.question = question.text;
    }

    // Sanitize question text (preserve line breaks, remove excessive whitespace)
    if (typeof question.question === 'string') {
      question.question = question.question
        .split('\n')
        .map(line => line.trim())
        .join('\n')
        .trim();
    } else if (question.question !== undefined && question.question !== null) {
      question.question = String(question.question).trim();
    } else {
      question.question = `Question ${index + 1}`;
    }

    // Validate image URL if provided
    if (question.imageUrl) {
      const urlPattern = /^https?:\/\/.+\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?.*)?$/i;
      const isValidUrl = urlPattern.test(question.imageUrl) || 
                       /^https?:\/\/.+/.test(question.imageUrl); // Allow any URL format
      
      if (!isValidUrl) {
        console.warn(`⚠️ Invalid image URL for question ${index + 1} in quiz ${quizId}: ${question.imageUrl}`);
        delete question.imageUrl; // Remove invalid URL
      } else {
        question.imageUrl = question.imageUrl.trim();
      }
    }

    // Ensure required fields
    if (!Number.isFinite(question.id)) {
      const parsedId = Number(question.id);
      question.id = Number.isFinite(parsedId) ? parsedId : index + 1;
    }
    if (!question.part || typeof question.part !== 'string') question.part = 'A';
    if (!Number.isFinite(question.points)) question.points = 10;
    if (typeof question.explanation !== 'string') question.explanation = question.explanation ? String(question.explanation) : '';

    // Normalize question type
    const validTypes = ['multiple-choice', 'text', 'code-output', 'ordering', 'matching', 'compiler', 'block'];
    if (!question.type || !validTypes.includes(question.type)) {
      if (question.matchingPairs && Array.isArray(question.matchingPairs) && question.matchingPairs.length > 0) {
        question.type = 'matching';
      } else if (question.orderingItems && Array.isArray(question.orderingItems) && question.orderingItems.length > 0) {
        question.type = 'ordering';
      } else if (question.isCompiler || question.compilerConfig) {
        question.type = 'compiler';
      } else if (question.isBlock || question.blockConfig) {
        question.type = 'block';
      } else if (question.codeSnippet && (!question.options || question.options.length === 0)) {
        question.type = 'code-output';
      } else {
        question.type = 'multiple-choice';
      }
    }

    // Ensure compiler flag and type stay synchronized for UI rendering & grading
    if (question.type === 'compiler' || question.isCompiler || (question.compilerConfig && typeof question.compilerConfig === 'object' && Object.keys(question.compilerConfig).length > 0)) {
      question.type = 'compiler';
      question.isCompiler = true;
    }

    // Preserve string[] accepted aliases for text questions and normalize entries
    if (question.type === 'text' && Array.isArray(question.correctAnswer)) {
      question.correctAnswer = question.correctAnswer
        .map(ans => (ans !== undefined && ans !== null ? String(ans).trim() : ''))
        .filter(Boolean);
    }

    // Normalize options to strings when present
    if (question.options && Array.isArray(question.options)) {
      question.options = question.options.map(opt => (typeof opt === 'string' ? opt : String(opt)));
    } else if (question.type === 'multiple-choice') {
      question.options = [];
    }

    // Normalize orderingItems
    if (question.orderingItems && Array.isArray(question.orderingItems)) {
      question.orderingItems = question.orderingItems.map(item => (typeof item === 'string' ? item : String(item)));
    }

    // Normalize matchingPairs
    if (question.matchingPairs && Array.isArray(question.matchingPairs)) {
      question.matchingPairs = question.matchingPairs
        .filter(p => p && typeof p === 'object')
        .map(p => ({
          left: p.left !== undefined ? String(p.left) : '',
          right: p.right !== undefined ? String(p.right) : ''
        }));
    }

    // Force option shuffling on every question across the platform
    question.shuffleOptions = true;

    return question;
  });
};

export const getQuizzes = async (req, res) => {
  try {
    const includeHidden = req.query.includeHidden === 'true';
    const subjectId = req.query.subjectId ? String(req.query.subjectId) : '';
    const cacheKey = `${includeHidden ? 'all' : 'visible'}:${subjectId}`;

    const cached = quizListCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      if (!includeHidden) {
        res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      }
      return res.json(cached.data);
    }

    const filter = includeHidden ? {} : {
      $or: [
        { isVisible: { $ne: false } },
        { isVisible: { $exists: false } }
      ]
    };

    if (subjectId) {
      filter.subjectId = subjectId;
    }

    // Fetch all quizzes including questions to show accurate question counts
    let quizzes = await Quiz.find(filter).lean();

    if (!Array.isArray(quizzes) || quizzes.length === 0) {
      const fallbackQuizzes = await loadStaticQuizzes();
      if (fallbackQuizzes.length > 0) {
        quizzes = fallbackQuizzes;
      }
    }
    
    // Sort quizzes by extracted number for proper "Session 1, Session 2, ... Session 10" ordering
    quizzes.sort((a, b) => {
        const getNum = (str) => {
            if (!str || typeof str !== 'string') return Number.MAX_SAFE_INTEGER;
            const match = str.match(/(\d+)/);
            return match ? parseInt(match[0], 10) : Number.MAX_SAFE_INTEGER;
        };
        
        const titleA = a.title || '';
        const titleB = b.title || '';
        
        const numA = getNum(titleA);
        const numB = getNum(titleB);
        
        if (numA !== numB) {
             return numA - numB;
        }
        return titleA.localeCompare(titleB, undefined, { numeric: true, sensitivity: 'base' });
    });

    const normalized = quizzes.map((quiz) => enforceQuizShuffleFlags({
      ...quiz,
      questions: Array.isArray(quiz.questions) ? quiz.questions : [],
      id: quiz.id || quiz._id?.toString()
    }));

    quizListCache.set(cacheKey, {
      data: normalized,
      expiresAt: Date.now() + QUIZ_LIST_CACHE_TTL_MS
    });

    if (!includeHidden) {
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    }

    res.json(normalized);
  } catch (error) {
    console.error('❌ Error fetching quizzes:', error);
    try {
      const fallbackQuizzes = await loadStaticQuizzes();
      if (fallbackQuizzes.length > 0) {
        const normalizedFallback = fallbackQuizzes.map((quiz) => enforceQuizShuffleFlags({
          ...quiz,
          questions: Array.isArray(quiz.questions) ? quiz.questions : [],
          id: quiz.id || quiz._id?.toString()
        }));
        return res.json(normalizedFallback);
      }
    } catch (fallbackError) {
      console.error('❌ Fallback quiz load failed:', fallbackError);
    }

    res.status(500).json({ 
      message: 'Server error', 
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

export const createQuiz = async (req, res) => {
  try {
    const quizData = { ...req.body };
    
    // Auto-generate ID if missing
    if (!quizData.id && quizData.title) {
      const slug = String(quizData.title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .substring(0, 40);
      quizData.id = `${slug || 'quiz'}-${crypto.randomBytes(3).toString('hex')}`;
    }

    // Check for duplicate ID
    const existing = await Quiz.findOne({ id: quizData.id });
    if (existing) {
      return res.status(400).json({ message: 'Quiz ID already exists' });
    }

    // Force quiz-level question shuffling
    quizData.shuffleQuestions = true;

    // Validate and sanitize questions
    if (quizData.questions && Array.isArray(quizData.questions)) {
      quizData.questions = sanitizeQuestions(quizData.questions, quizData.id);
    }

    const newQuiz = new Quiz(quizData);
    await newQuiz.save();
    invalidateQuizListCache();
    
    console.log(`✅ Quiz created: ${newQuiz.title} (${newQuiz.id})`);

    // Broadcast notification strictly to students (tracked via waitUntil on Vercel)
    runInBackground(
      createAndSendNotification(req.app, {
        recipientId: 'all',
        recipientRole: 'student',
        senderId: req.user?.userId || 'admin',
        type: 'new_quiz',
        title: 'New Quiz Added! 🎯',
        message: `"${newQuiz.title}" has just been added under ${newQuiz.category || 'General'}. Test your skills now!`,
        link: '/quizzes',
        metadata: { quizId: newQuiz.id, title: newQuiz.title, category: newQuiz.category }
      }),
      'create-quiz-notification'
    );

    res.status(201).json(newQuiz);
  } catch (error) {
    console.error('❌ Error creating quiz:', error);
    res.status(500).json({ message: 'Error creating quiz', error: error.message });
  }
};

export const importQuizzes = async (req, res) => {
  try {
    let quizzes = req.body;
    
    // Support wrapped envelopes ({ _aiPrompt, quizzes: [...] }) or single quiz objects
    if (!Array.isArray(quizzes)) {
      if (typeof quizzes === 'object' && quizzes !== null && Array.isArray(quizzes.quizzes)) {
        quizzes = quizzes.quizzes;
      } else if (typeof quizzes === 'object' && quizzes !== null && (quizzes.id || quizzes.title)) {
        quizzes = [quizzes];
      } else {
        return res.status(400).json({ message: 'Expected an array of quizzes or a valid quiz object' });
      }
    }

    const results = [];
    const errors = [];
    
    for (let i = 0; i < quizzes.length; i++) {
      let quiz = quizzes[i];
      if (!quiz || typeof quiz !== 'object') {
        errors.push(`Quiz at index ${i} is not a valid object.`);
        continue;
      }

      if (!quiz.title) {
        errors.push(`Quiz at index ${i} is missing a title: ${JSON.stringify(quiz).substring(0, 50)}...`);
        continue;
      }

      // Generate id if missing
      if (!quiz.id) {
        const slug = String(quiz.title)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')
          .substring(0, 40);
        quiz.id = `${slug || 'quiz'}-${crypto.randomBytes(3).toString('hex')}`;
      }
      
      try {
        // Clone to avoid mutating raw input
        quiz = { ...quiz };

        // Normalize default fields
        quiz.category = quiz.category || 'General';
        quiz.difficulty = quiz.difficulty || 'medium';
        quiz.description = quiz.description || quiz.title || 'Imported quiz';
        quiz.timeLimit = Number.isFinite(Number(quiz.timeLimit)) ? Number(quiz.timeLimit) : 15;
        quiz.passingScore = Number.isFinite(Number(quiz.passingScore)) ? Number(quiz.passingScore) : 70;
        quiz.coinsReward = Number.isFinite(Number(quiz.coinsReward)) 
          ? Number(quiz.coinsReward) 
          : (Number.isFinite(Number(quiz.coinReward)) ? Number(quiz.coinReward) : 10);
        quiz.xpReward = Number.isFinite(Number(quiz.xpReward)) ? Number(quiz.xpReward) : 50;
        quiz.quizType = quiz.quizType || (quiz.isQuestionPool ? 'pool' : 'quiz');
        quiz.questionsPerAttempt = Number.isFinite(Number(quiz.questionsPerAttempt)) ? Number(quiz.questionsPerAttempt) : 10;
        quiz.shuffleQuestions = true;

        // Validate and sanitize questions before import
        if (quiz.questions && Array.isArray(quiz.questions)) {
          quiz.questions = sanitizeQuestions(quiz.questions, quiz.id);
        } else {
          quiz.questions = [];
        }

        // Remove _id and embedded template _aiPrompt metadata before persisting
        if (quiz._id) {
          delete quiz._id;
        }
        if (quiz._aiPrompt) {
          delete quiz._aiPrompt;
        }

        const updated = await Quiz.findOneAndUpdate(
          { id: quiz.id },
          quiz,
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        results.push(updated);
        console.log(`✅ Imported/Updated quiz: ${quiz.title} (${quiz.id})`);
      } catch (err) {
        errors.push(`Error importing quiz "${quiz.title || quiz.id}": ${err.message}`);
      }
    }
    
    if (results.length === 0 && errors.length > 0) {
        return res.status(400).json({ message: 'Failed to import quizzes', errors });
    }
    
    if (results.length > 0) {
      invalidateQuizListCache();
      const titles = results.slice(0, 3).map(q => `"${q.title}"`).join(', ') + (results.length > 3 ? ` and ${results.length - 3} more` : '');
      runInBackground(
        createAndSendNotification(req.app, {
          recipientId: 'all',
          recipientRole: 'student',
          senderId: req.user?.userId || 'admin',
          type: 'new_quiz',
          title: `${results.length} New Quiz${results.length > 1 ? 'zes' : ''} Published! 📚`,
          message: `New quiz content available: ${titles}. Check them out!`,
          link: '/quizzes',
          metadata: { count: results.length }
        }),
        'import-quiz-notification'
      );
    }

    res.json({ 
        message: `Imported ${results.length} quiz${results.length !== 1 ? 'zes' : ''} successfully`, 
        count: results.length,
        errors: errors.length > 0 ? errors : undefined
    });
  } catch (error) {
    console.error('❌ Error importing quizzes:', error);
    res.status(500).json({ message: 'Error importing quizzes', error: error.message });
  }
};

export const updateQuiz = async (req, res) => {
  try {
    let { id } = req.params;
    if (!id && req.params && typeof req.params[0] === 'string') {
      id = decodeURIComponent(req.params[0].replace(/^\/+/, ''));
    }
    if (!id) {
      return res.status(400).json({ message: 'Invalid quiz id' });
    }
    
    const updates = { ...req.body, shuffleQuestions: true };
    
    // Validate and sanitize questions if they're being updated
    if (updates.questions && Array.isArray(updates.questions)) {
      updates.questions = sanitizeQuestions(updates.questions, id);
    }
    
    const updatedQuiz = await Quiz.findOneAndUpdate({ id: id }, updates, { new: true, runValidators: true });
    
    if (!updatedQuiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }
    invalidateQuizListCache();
    
    console.log(`✅ Quiz updated: ${updatedQuiz.title} (${updatedQuiz.id})`);
    res.json(updatedQuiz);
  } catch (error) {
    console.error('❌ Error updating quiz:', error);
    res.status(500).json({ message: 'Error updating quiz', error: error.message });
  }
};

export const deleteQuiz = async (req, res) => {
  try {
    let { id } = req.params;
    if (!id && req.params && typeof req.params[0] === 'string') {
      id = decodeURIComponent(req.params[0].replace(/^\/+/, ''));
    }
    if (!id) {
      return res.status(400).json({ message: 'Invalid quiz id' });
    }
    const deletedQuiz = await Quiz.findOneAndDelete({ id: id });
    
    if (!deletedQuiz) {
        return res.status(404).json({ message: 'Quiz not found' });
    }
    invalidateQuizListCache();
    res.json({ message: 'Quiz deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting quiz', error: error.message });
  }
};

/**
 * Get a tailored quiz session for taking a quiz.
 * If the quiz is a Question Pool / Bank, returns a non-repeating subset of questions
 * chosen from the questions the user hasn't seen yet in their current cycle.
 */
export const getQuizSession = async (req, res) => {
  try {
    let { id } = req.params;
    if (!id && req.params && typeof req.params[0] === 'string') {
      id = decodeURIComponent(req.params[0].replace(/^\/+/, ''));
    }
    const userId = req.query.userId || req.headers['x-user-id'] || req.user?.userId;

    let quiz = await Quiz.findOne({ id }).lean();
    if (!quiz) {
      quiz = await Quiz.findById(id).lean().catch(() => null);
    }

    if (!quiz) {
      // Check fallback static quizzes
      const fallbackQuizzes = await loadStaticQuizzes();
      quiz = fallbackQuizzes.find(q => q.id === id || q._id === id);
    }

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    const isPool = Boolean(
      quiz.isQuestionPool ||
      quiz.quizType === 'pool' ||
      (quiz.questionsPerAttempt && quiz.questionsPerAttempt < (quiz.questions?.length || 0))
    );

    if (!isPool || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      return res.json({
        quiz: enforceQuizShuffleFlags({
          ...quiz,
          id: quiz.id || quiz._id?.toString(),
          questions: Array.isArray(quiz.questions) ? quiz.questions : []
        }),
        isQuestionPool: false,
        totalPoolQuestions: quiz.questions?.length || 0,
        questionsInAttempt: quiz.questions?.length || 0
      });
    }

    const totalPoolSize = quiz.questions.length;
    const batchSize = Math.max(1, Math.min(quiz.questionsPerAttempt || 10, totalPoolSize));

    // If no userId (guest mode), return a random batch
    if (!userId) {
      const shuffled = shuffleArray(quiz.questions);
      const selected = shuffled.slice(0, batchSize);
      return res.json({
        quiz: enforceQuizShuffleFlags({
          ...quiz,
          id: quiz.id || quiz._id?.toString(),
          questions: selected
        }),
        isQuestionPool: true,
        totalPoolQuestions: totalPoolSize,
        seenCount: 0,
        remainingCount: totalPoolSize,
        questionsInAttempt: selected.length,
        completedCycles: 0,
        poolCompletionPercentage: 0
      });
    }

    // Authenticated user: track seen questions
    const quizIdentifiers = [quiz.id, quiz._id?.toString(), id].filter(Boolean);
    let progress = await QuestionPoolProgress.findOne({ userId, quizId: { $in: quizIdentifiers } });
    if (!progress) {
      progress = new QuestionPoolProgress({
        userId,
        quizId: quiz.id || quiz._id?.toString() || id,
        seenQuestionIds: [],
        completedCycles: 0
      });
      await progress.save();
    }

    const seenSet = new Set((progress.seenQuestionIds || []).map(qId => String(qId)));

    // Filter questions not seen in the current cycle
    let unseenQuestions = quiz.questions.filter((q, idx) => {
      const qKey = q.id !== undefined && q.id !== null ? String(q.id) : String(idx);
      return !seenSet.has(qKey);
    });

    let completedCycleNow = false;

    // If all questions have been seen (100% pool reached), reset for next cycle
    if (unseenQuestions.length === 0) {
      progress.completedCycles = (progress.completedCycles || 0) + 1;
      progress.seenQuestionIds = [];
      await progress.save();
      seenSet.clear();
      unseenQuestions = [...quiz.questions];
      completedCycleNow = true;
    }

    // Shuffle unseen questions to select a random batch
    const shuffledUnseen = shuffleArray(unseenQuestions);
    // If unseenQuestions has fewer items than batchSize (e.g. last 5 questions), serve all remaining
    const selectedQuestions = shuffledUnseen.slice(0, batchSize);

    res.json({
      quiz: enforceQuizShuffleFlags({
        ...quiz,
        id: quiz.id || quiz._id?.toString(),
        questions: selectedQuestions
      }),
      isQuestionPool: true,
      totalPoolQuestions: totalPoolSize,
      seenCount: seenSet.size,
      remainingCount: unseenQuestions.length,
      questionsInAttempt: selectedQuestions.length,
      completedCycles: progress.completedCycles || 0,
      poolCompletionPercentage: totalPoolSize > 0 ? Math.round((seenSet.size / totalPoolSize) * 100) : 0,
      justResetCycle: completedCycleNow
    });
  } catch (error) {
    console.error('❌ Error getting quiz session:', error);
    res.status(500).json({ message: 'Error getting quiz session', error: error.message });
  }
};

/**
 * Get question pool progress for a user on a specific quiz
 */
export const getPoolProgress = async (req, res) => {
  try {
    let { id } = req.params;
    if (!id && req.params && typeof req.params[0] === 'string') {
      id = decodeURIComponent(req.params[0].replace(/^\/+/, ''));
    }
    const userId = req.query.userId || req.headers['x-user-id'] || req.user?.userId;

    if (!userId) {
      return res.status(400).json({ message: 'userId is required' });
    }

    let quiz = await Quiz.findOne({ id }).lean();
    if (!quiz) {
      quiz = await Quiz.findById(id).lean().catch(() => null);
    }
    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    const quizIdentifiers = [quiz.id, quiz._id?.toString(), id].filter(Boolean);
    const progress = await QuestionPoolProgress.findOne({ userId, quizId: { $in: quizIdentifiers } }).lean();
    const totalPoolQuestions = quiz.questions?.length || 0;
    const seenCount = progress ? (progress.seenQuestionIds?.length || 0) : 0;
    const remainingCount = Math.max(0, totalPoolQuestions - seenCount);
    const completedCycles = progress ? (progress.completedCycles || 0) : 0;
    const percentage = totalPoolQuestions > 0 ? Math.round((seenCount / totalPoolQuestions) * 100) : 0;

    res.json({
      quizId: quiz.id,
      totalPoolQuestions,
      seenCount,
      remainingCount,
      completedCycles,
      percentage
    });
  } catch (error) {
    console.error('❌ Error getting pool progress:', error);
    res.status(500).json({ message: 'Error getting pool progress', error: error.message });
  }
};

/**
 * Manually reset a user's question pool progress for a quiz
 */
export const resetPoolProgress = async (req, res) => {
  try {
    let { id } = req.params;
    if (!id && req.params && typeof req.params[0] === 'string') {
      id = decodeURIComponent(req.params[0].replace(/^\/+/, ''));
    }
    const userId = req.body?.userId || req.query?.userId || req.headers['x-user-id'] || req.user?.userId;

    if (!userId) {
      return res.status(400).json({ message: 'userId is required' });
    }

    let quiz = await Quiz.findOne({ id }).lean();
    if (!quiz) {
      quiz = await Quiz.findById(id).lean().catch(() => null);
    }
    const targetQuizId = quiz ? quiz.id : id;

    await QuestionPoolProgress.findOneAndUpdate(
      { userId, quizId: targetQuizId },
      { seenQuestionIds: [] },
      { upsert: true }
    );

    res.json({ message: 'Question pool progress reset successfully', quizId: targetQuizId });
  } catch (error) {
    console.error('❌ Error resetting pool progress:', error);
    res.status(500).json({ message: 'Error resetting pool progress', error: error.message });
  }
};
