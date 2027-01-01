import express from 'express';
import * as authController from '../controllers/authController.js';

import { validate, registerSchema, loginSchema } from '../middleware/validationMiddleware.js';
import { verifyAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/register/request-verification', validate(registerSchema), authController.requestRegistrationVerification);
router.post('/register/verify', authController.verifyRegistration);
router.post('/register', validate(registerSchema), authController.register);
router.post('/login', validate(loginSchema), authController.login);
router.post('/auth/demo', authController.demoLogin);
router.post('/auth/google', authController.googleAuth);
router.post('/verify-session', authController.verifySession);
router.get('/verify-session', authController.verifySession);
router.post('/forgot-password', authController.forgotPassword);
router.post('/verify-reset-code', authController.verifyResetCode);
router.post('/reset-password', authController.resetPassword);
router.post('/change-password', authController.changePassword);
router.post('/admin/change-user-password', verifyAdmin, authController.adminChangeUserPassword);
router.post('/admin/create-user', verifyAdmin, authController.adminCreateUser);

export default router;
