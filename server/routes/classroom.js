import express from 'express';
import * as classroomController from '../controllers/classroomController.js';

import { createHash } from 'node:crypto';
const router = express.Router();

// Guest and signed-in players both need proof of this tab's room membership.
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const key = req.get('X-Classroom-Session');
  if (!/^[a-f0-9]{64}$/.test(key || '')) return res.status(401).json({message:'Reopen the arena to start a session.'});
  req.classroomDigest = createHash('sha256').update(key).digest('hex');
  next();
});

router.get('/active', classroomController.listActiveRooms);
router.post('/rooms', classroomController.createRoom);
router.post('/rooms/:pin/join', classroomController.joinRoom);
router.get('/rooms/:pin/state', classroomController.getRoomState);
router.patch('/rooms/:pin/settings', classroomController.updateRoomSettings);
router.post('/rooms/:pin/bot', classroomController.togglePracticeBot);
router.post('/rooms/:pin/start', classroomController.startRoom);
router.post('/rooms/:pin/submit', classroomController.submitAnswer);
router.post('/rooms/:pin/reveal', classroomController.revealQuestion);
router.post('/rooms/:pin/next', classroomController.nextQuestion);
router.post('/rooms/:pin/invite', classroomController.inviteToRoom);
router.post('/rooms/:pin/leave', classroomController.leaveRoom);
router.delete('/rooms/:pin', classroomController.closeRoom);

export default router;
