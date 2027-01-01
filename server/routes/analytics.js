import express from 'express';
import * as analyticsController from '../controllers/analyticsController.js';
import { verifyUser, verifyAdmin, extractOptionalUser } from '../middleware/authMiddleware.js';

const router = express.Router();

// Mount at /api
router.get('/analytics/summary', extractOptionalUser, analyticsController.getAnalyticsSummary);
router.post('/analytics/ai-analysis', extractOptionalUser, analyticsController.getAiMistakeAnalysis);
router.get('/analytics/questions', verifyUser, verifyAdmin, analyticsController.getQuestionAnalytics);
router.get('/analytics/cohorts', verifyUser, verifyAdmin, analyticsController.getCohortAnalytics);
router.get('/analytics/live-proctoring', verifyUser, verifyAdmin, analyticsController.getLiveProctoringData);
router.get('/data', verifyUser, analyticsController.getData);

export default router;
