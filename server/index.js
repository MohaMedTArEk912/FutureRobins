import dotenv from 'dotenv';
import { validateEnv } from './utils/envValidator.js';

// Load environment variables with override: true so changes in .env take effect immediately
dotenv.config({ override: true });

// Validate environment variables and secret entropy
validateEnv();

// Provider and key presence checks (non-fatal)
if (!process.env.GROQ_API_KEY || !String(process.env.GROQ_API_KEY).trim()) {
  console.warn('⚠️  GROQ_API_KEY is missing. Groq requests will fail until set.');
} else {
  console.log('✅ Groq API Key loaded successfully');
}

import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { connectToDatabase, dbMiddleware, getDbDiagnostics, getMongoUri } from './middleware/dbMiddleware.js';

import compression from 'compression';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { resolveJwtSecret } from './utils/jwtSecret.js';
import { mongoSanitizeMiddleware } from './middleware/mongoSanitize.js';
import hpp from 'hpp';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.join(__dirname, '..');
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import quizRoutes from './routes/quizzes.js';
import attemptRoutes from './routes/attempts.js';
import reviewRoutes from './routes/reviews.js';
import challengeRoutes from './routes/challenges.js';
import shopRoutes from './routes/shop.js';
import engagementRoutes from './routes/engagement.js';
import analyticsRoutes from './routes/analytics.js';
import badgeRoutes from './routes/badges.js';
import badgeNodesRoutes from './routes/badgeNodes.js';
import badgeTreesRoutes from './routes/badgeTrees.js';
import classRoutes from './routes/classRoutes.js';
import compilerRoutes from './routes/compiler.js';
import aiRoutes from './routes/ai.js';
import subjectRoutes from './routes/subjects.js';
import aiStudioRoutes from './routes/aiStudio.js';
import trackRequestRoutes from './routes/trackRequests.js';
import notificationRoutes from './routes/notifications.js';
import supportRoutes from './routes/support.js';
import newsletterRoutes from './routes/newsletter.js';
import presentationRoutes from './routes/presentations.js';
import classroomRoutes from './routes/classroom.js';
import { cleanupExpiredClassroomRooms } from './controllers/classroomController.js';
import { verifyEmailService } from './services/emailService.js';

// Strictly whitelisted origins (No broad wildcard *.vercel.app or *.netlify.app domains)
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "https://futurerobins.netlify.app",
  "https://quiz-platform-mt.vercel.app",
  "https://thequizplatform.netlify.app",
  "https://thequizplatform.vercel.app",
  "https://quiz-platform-dun.vercel.app"
];

if (process.env.CLIENT_URL) {
  const customClientUrl = process.env.CLIENT_URL.trim();
  if (!allowedOrigins.includes(customClientUrl)) {
    allowedOrigins.push(customClientUrl);
  }
}

const isOriginAllowed = (origin) => {
  if (!origin) return true; // allow mobile apps/curl/server-to-server
  if (allowedOrigins.includes(origin)) return true;
  // Allow all localhost and 127.0.0.1 origins on any port for local development
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return false;
};

const isServerless = !!process.env.VERCEL;

const app = express();

// Trust proxy for Vercel/reverse proxy deployments
app.set('trust proxy', 1);
let httpServer = null;
let io = null;

if (!isServerless) {
  httpServer = createServer(app);

  // Set timeout for long-running requests (like AI quiz generation)
  httpServer.setTimeout(300000);           // Socket timeout: 5 minutes
  httpServer.keepAliveTimeout = 300000;    // Keep-alive: 5 minutes
  httpServer.headersTimeout = 310000;      // Headers: ~5.2 minutes

  // Socket.io configuration with strict CORS
  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
      methods: ["GET", "POST"],
      credentials: true
    },
    transports: ['websocket', 'polling'],
    allowEIO3: true,
    pingTimeout: 60000,
    pingInterval: 25000
  });
}

// Attach IO to app for controllers (null on serverless)
app.set('io', io);

const PORT = process.env.PORT || 5000;

// Enforce HTTPS redirection in production
if (process.env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    const proto = req.headers['x-forwarded-proto'];
    if (proto && proto !== 'https') {
      return res.redirect(301, `https://${req.hostname}${req.originalUrl}`);
    }
    next();
  });
}

// Strict CORS Whitelist
app.use(cors({
  origin: function (origin, callback) {
    if (isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization', 'x-user-id', 'X-Classroom-Session']
}));

// Spend Cap: strict 2mb body parser limit to prevent payload flooding DoS
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ limit: '2mb', extended: true }));
app.use(compression());

// NoSQL Operator Injection Sanitizer (Express 5 compatible)
app.use(mongoSanitizeMiddleware);

// Advanced Security Headers via Helmet
app.use(helmet({
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  frameguard: {
    action: 'deny'
  },
  noSniff: true,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://apis.google.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:", "http:"],
      connectSrc: ["'self'", "https:", "http:", "wss:", "ws:"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
}));

// Rate Limiting (Keyed per authenticated user or normalized IP so shared school/office NAT IPs never block classrooms)
const isLocalEnv = process.env.NODE_ENV !== 'production' || process.env.LOCAL_DEV === 'true';

const extractVerifiedUserId = (req) => {
  const authHeader = req.headers?.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(authHeader.split(' ')[1], resolveJwtSecret());
    return decoded?.userId ? String(decoded.userId) : null;
  } catch {
    return null;
  }
};

const getClientIpKey = (req) => ipKeyGenerator(req.ip || req.socket?.remoteAddress || '127.0.0.1');

// Tier 1: General API limiter (per-user bucket when signed in; high shared-IP headroom otherwise)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: (req) => (extractVerifiedUserId(req) ? 800 : 1200),
  keyGenerator: (req) => {
    const userId = extractVerifiedUserId(req);
    return userId ? `user:${userId}` : `ip:${getClientIpKey(req)}`;
  },
  message: {
    success: false,
    message: 'Too many requests, please try again shortly'
  },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  skip: (req) => {
    if (isLocalEnv) return true;
    if (req.path === '/health-check' || req.originalUrl === '/api/health-check') return true;
    if (
      req.method === 'GET' &&
      (req.path.startsWith('/classroom/rooms/') || req.path === '/classroom/active')
    ) {
      return true;
    }
    const ip = req.ip || req.connection?.remoteAddress || '';
    const host = req.hostname || req.headers.host || '';
    return (
      ip === '127.0.0.1' ||
      ip === '::1' ||
      ip === '::ffff:127.0.0.1' ||
      host.includes('localhost') ||
      host.includes('127.0.0.1')
    );
  }
});

// Tier 2A: Brute-Force Auth Limiter per (IP + email), ignoring successful logins so shared classrooms never lock out
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const email = String(req.body?.email || '').toLowerCase().trim().slice(0, 120);
    return `${getClientIpKey(req)}:${email || 'anon'}`;
  },
  message: {
    success: false,
    message: 'Too many failed authentication attempts for this account. Please try again after 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  skip: () => isLocalEnv
});

// Tier 2B: Broad IP ceiling for auth failure flooding/credential stuffing while supporting large classroom logins
const authIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => getClientIpKey(req),
  message: {
    success: false,
    message: 'Too many failed authentication attempts from this network. Please try again after 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  skip: () => isLocalEnv
});

// Tier 3: Heavy Resource / Export Limiter (30 requests / 15 minutes per user/IP)
const heavyResourceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => {
    const userId = extractVerifiedUserId(req);
    return userId ? `heavy_user:${userId}` : `heavy_ip:${getClientIpKey(req)}`;
  },
  message: {
    success: false,
    message: 'Resource limit exceeded. Please slow down.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  skip: () => isLocalEnv
});

if (!isLocalEnv) {
  app.use('/api', limiter);
}

// Attach Tier 2 & Tier 3 Rate Limiters
app.use('/api/login', authLimiter, authIpLimiter);
app.use('/api/register', authLimiter, authIpLimiter);
app.use('/api/register/request-verification', authLimiter, authIpLimiter);
app.use('/api/register/verify', authLimiter, authIpLimiter);
app.use('/api/forgot-password', authLimiter, authIpLimiter);
app.use('/api/ai-studio/generate', heavyResourceLimiter);
app.use('/api/ai-studio/materials', heavyResourceLimiter);

// Parameter Pollution Protection
app.use(hpp());

// Basic XSS Protection header
app.use((req, res, next) => {
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

// Health Check Route (Bypasses DB middleware)
app.get('/api/health-check', (req, res) => {
  const diagnostics = getDbDiagnostics();
  res.status(200).json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    env: {
      mongo_defined: diagnostics.is_uri_defined,
      client_url: process.env.CLIENT_URL || null,
      node_env: process.env.NODE_ENV || 'development'
    },
    database: diagnostics
  });
});

// API handlers require the database. The health check and static pages can be served independently.
app.use('/api', dbMiddleware);

// Mount Routes
app.use('/api', authRoutes);
app.use('/api', userRoutes); // mounts /users/:userId etc.
app.use('/api/quizzes', quizRoutes);
app.use('/api/attempts', attemptRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/challenges', challengeRoutes);
app.use('/api/shop', shopRoutes);
app.use('/api', engagementRoutes); // mounts /daily-challenge, /skill-tracks, /tournaments
app.use('/api', analyticsRoutes); // mounts /analytics/summary, /data
app.use('/api/clans', classRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/compiler', compilerRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/ai-studio', aiStudioRoutes);

app.use('/api/badges', badgeRoutes);
app.use('/api/badge-nodes', badgeNodesRoutes);
app.use('/api/badge-trees', badgeTreesRoutes);
app.use('/api/track-requests', trackRequestRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/presentations', presentationRoutes);
app.use('/api/classroom', classroomRoutes);


// Socket.io event handlers (disabled on Vercel serverless)
// In-memory game state
const gameRooms = new Map();
const classroomRooms = new Map();
// Presence tracking: userId -> Set of socket IDs (user can have multiple tabs)
const onlineUsers = new Map();

if (io) io.on('connection', (socket) => {
  if (process.env.NODE_ENV !== 'production') {
    console.log('✅ Client connected:', socket.id);
  }
  
  socket.on('join_user', async (payload) => {
    const rawUserId = typeof payload === 'string' ? payload : payload?.userId;
    const hintRole = typeof payload === 'object' && payload !== null ? payload.role : undefined;
    const userId = typeof rawUserId === 'string' ? rawUserId.trim() : '';
    if (!userId) return;

    // Leave previous user/role rooms if socket switched user or role on the same tab
    if (socket.userId && socket.userId !== userId) {
      socket.leave(socket.userId);
      const prevSockets = onlineUsers.get(socket.userId);
      if (prevSockets) {
        prevSockets.delete(socket.id);
        if (prevSockets.size === 0) {
          onlineUsers.delete(socket.userId);
          io.emit('user_offline', { userId: socket.userId });
        }
      }
    }
    socket.leave('role:admin');
    socket.leave('role:teacher');
    socket.leave('role:student');

    socket.userId = userId; // Store userId on socket
    socket.join(userId);

    // Join verified role room so role-scoped notifications only reach matching active roles
    let effectiveRole = hintRole === 'admin' ? 'admin' : hintRole === 'teacher' ? 'teacher' : 'student';
    try {
      const dbUser = await User.findOne({ userId }).select('role isAdmin').lean();
      if (dbUser) {
        effectiveRole = (dbUser.role === 'admin' || dbUser.isAdmin === true)
          ? 'admin'
          : dbUser.role === 'teacher'
            ? 'teacher'
            : 'student';
      }
    } catch {
      // Fall back to normalized hintRole if DB lookup is momentarily unavailable
    }
    socket.userRole = effectiveRole;
    socket.join(`role:${effectiveRole}`);
    
    // Track presence
    const wasOnline = onlineUsers.has(userId);
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.id);
    
    // Broadcast online status if this is their first connection
    if (!wasOnline) {
      io.emit('user_online', { userId });
    }
    
    if (process.env.NODE_ENV !== 'production') {
      console.log(`👤 User ${userId} (${effectiveRole}) joined room (online: ${onlineUsers.size} users)`);
    }
  });

  // Check if a specific user is online
  socket.on('check_user_online', (userId, callback) => {
    const isOnline = onlineUsers.has(userId) && onlineUsers.get(userId).size > 0;
    if (typeof callback === 'function') {
      callback({ userId, isOnline });
    } else {
      socket.emit('user_status', { userId, isOnline });
    }
  });

  // Get all online users (for bulk status check)
  socket.on('get_online_users', (userIds, callback) => {
    const statuses = {};
    for (const uid of userIds) {
      statuses[uid] = onlineUsers.has(uid) && onlineUsers.get(uid).size > 0;
    }
    if (typeof callback === 'function') {
      callback(statuses);
    } else {
      socket.emit('online_users_status', statuses);
    }
  });

  // Direct messaging
  socket.on('send_direct_message', (message) => {
    if (!message || !message.receiverId) return;
    
    // Forward to receiver's room
    io.to(message.receiverId).emit('new_direct_message', message);
    
    if (process.env.NODE_ENV !== 'production') {
      console.log(`💬 DM from ${message.senderId} to ${message.receiverId}`);
    }
  });

  socket.on('join_game_room', (roomId) => {
    socket.join(roomId);
    if (process.env.NODE_ENV !== 'production') {
      console.log(`🚪 Socket ${socket.id} (User: ${socket.userId}) joined game room ${roomId}`);
    }

    // Initialize or update room state
    if (!gameRooms.has(roomId)) {
      gameRooms.set(roomId, { players: {} });
    }
    
    // Register player in room if userId is known
    if (socket.userId) {
        const room = gameRooms.get(roomId);
        if (!room.players[socket.userId]) {
            room.players[socket.userId] = { finished: false, score: 0, timeTaken: 0 };
        }
    }

    // Check room size to auto-start
    const roomSize = io.sockets.adapter.rooms.get(roomId)?.size || 0;
    if (roomSize === 2) {
      io.to(roomId).emit('match_ready');
    }
  });

  socket.on('challenge_user', ({ to, quizId, from }) => {
     // Alias to invite_friend architecture or direct handling
     // We need detailed info. Best to stick to invite_friend, but let's handle this payload too just in case.
     // In a real app, we'd fetch names. For now, assuming client sends 'invite_friend' usually.
     // If client sends 'challenge_user', we will forward it as 'game_invite' if we can,
     // or better, rely on the client fixing the emit name.
     // IMPLEMENTATION DECISION: I will fix the Client to use 'invite_friend' to match existing server logic.
     // BUT, I will add this handler to ensure backward compatibility or catch the lingering event.
     io.to(to).emit('game_invite', {
        fromId: from,
        fromName: 'Friend', // Fallback as we don't have name easily here without DB lookup
        quizId,
        roomId: `room_${from}_${to}_${Date.now()}`
     });
  });

  socket.on('invite_friend', ({ fromId, toId, fromName, quizId }) => {
    const roomId = `room_${fromId}_${toId}_${Date.now()}`;
    io.to(toId).emit('game_invite', {
      fromId,
      fromName,
      quizId,
      roomId
    });
    // Also let the sender know the Room ID to join!
    socket.emit('challenge_created', { roomId });
    
    if (process.env.NODE_ENV !== 'production') {
      console.log(`🎮 Game invite sent from ${fromName} to ${toId}`);
    }
  });

  socket.on('update_progress', ({ roomId, userId, score, currentQuestion, percentage, correctAnswers, timeElapsed, accuracy }) => {
    socket.to(roomId).emit('opponent_progress', {
      userId,
      score,
      currentQuestion,
      percentage,
      correctAnswers: correctAnswers || 0,
      timeElapsed: timeElapsed || 0,
      accuracy: accuracy || 0
    });
    
    // Update server state if possible
    if (gameRooms.has(roomId)) {
        const room = gameRooms.get(roomId);
        if (room.players[userId]) {
            room.players[userId].score = score;
            room.players[userId].currentQuestion = currentQuestion;
            room.players[userId].correctAnswers = correctAnswers || 0;
            room.players[userId].timeElapsed = timeElapsed || 0;
        } else {
            // Lazy init if missed join
            room.players[userId] = { 
                finished: false, 
                score, 
                timeTaken: 0,
                currentQuestion: currentQuestion || 0,
                correctAnswers: correctAnswers || 0,
                timeElapsed: timeElapsed || 0
            };
        }
    }
  });

  socket.on('quiz_completed', ({ roomId, userId, score, timeTaken }) => {
    if (!gameRooms.has(roomId)) return;
    
    const room = gameRooms.get(roomId);
    if (!room.players[userId]) {
         room.players[userId] = { finished: true, score, timeTaken };
    } else {
         room.players[userId].finished = true;
         room.players[userId].score = score;
         room.players[userId].timeTaken = timeTaken;
    }
    
    // Check if expected number of players finished (assuming 2 for VS)
    const playerIds = Object.keys(room.players);
    const allFinished = playerIds.length >= 2 && playerIds.every(id => room.players[id].finished);
    
    if (allFinished) {
        // Calculate Winner with improved logic
        const players = Object.entries(room.players).map(([id, stats]) => ({ 
            id, 
            ...stats,
            correctAnswers: stats.correctAnswers || 0,
            timeElapsed: stats.timeElapsed || stats.timeTaken || 0
        }));
        
        // Improved sorting: 1) Correct answers, 2) Score, 3) Time (faster is better)
        players.sort((a, b) => {
            // First priority: Correct answers
            if (b.correctAnswers !== a.correctAnswers) {
                return b.correctAnswers - a.correctAnswers;
            }
            // Second priority: Score
            if (b.score !== a.score) {
                return b.score - a.score;
            }
            // Third priority: Time (faster wins)
            return a.timeElapsed - b.timeElapsed;
        });
        
        const winner = players[0];
        const runnerUp = players[1];
        
        // Draw if same correct answers, score, and time (within 1 second tolerance)
        const isDraw = winner.correctAnswers === runnerUp.correctAnswers &&
                      winner.score === runnerUp.score &&
                      Math.abs(winner.timeElapsed - runnerUp.timeElapsed) <= 1;
        
        io.to(roomId).emit('game_over', {
            winnerId: isDraw ? null : winner.id,
            isDraw,
            results: room.players
        });
        
        // Cleanup room after delay
        setTimeout(() => {
            gameRooms.delete(roomId);
        }, 3600000); // 1 hour cleanup just in case
    }
  });

  // ========== CLASSROOM MULTIPLAYER & TURN-BASED EVENTS ==========
  socket.on('subscribe_classroom', ({ pin }) => {
    if (!pin) return;
    socket.join(`classroom_${String(pin).trim()}`);
  });

  socket.on('join_classroom', ({ pin, user, quizData }) => {
    if (!pin || !user) return;
    const roomId = `classroom_${pin}`;
    socket.join(roomId);

    if (!classroomRooms.has(roomId)) {
      classroomRooms.set(roomId, {
        pin,
        hostId: user.id || user.userId,
        hostName: user.name || 'Host',
        quizData: quizData || null,
        players: [],
        currentTurnUserId: user.id || user.userId,
        currentQuestionIndex: 0,
        gameState: 'lobby'
      });
    }

    const room = classroomRooms.get(roomId);
    if (quizData && !room.quizData) {
      room.quizData = quizData;
    }

    const playerId = user.id || user.userId || `guest_${socket.id}`;
    const playerName = user.name || 'Student';
    const existingIdx = room.players.findIndex(p => p.id === playerId);
    if (existingIdx === -1) {
      room.players.push({
        id: playerId,
        name: playerName,
        score: 0,
        streak: 0,
        socketId: socket.id
      });
    } else {
      room.players[existingIdx].socketId = socket.id;
      room.players[existingIdx].name = playerName;
    }

    if (!room.currentTurnUserId && room.players.length > 0) {
      room.currentTurnUserId = room.players[0].id;
    }

    if (process.env.NODE_ENV !== 'production') {
      console.log(`🎓 Classroom ${pin}: ${playerName} (${playerId}) joined. Total players: ${room.players.length}`);
    }

    // Broadcast updated state to room
    io.to(roomId).emit('classroom_state_sync', {
      pin,
      players: room.players,
      currentTurnUserId: room.currentTurnUserId,
      currentQuestionIndex: room.currentQuestionIndex,
      gameState: room.gameState,
      quizData: room.quizData
    });
  });

  socket.on('classroom_invite_user', ({ toUserId, fromUser, pin, quizTitle }) => {
    if (!toUserId) return;
    io.to(toUserId).emit('classroom_invite_received', {
      fromUser: fromUser || { name: 'Host' },
      pin,
      quizTitle: quizTitle || 'Classroom Arena Quiz',
      timestamp: Date.now()
    });
    if (process.env.NODE_ENV !== 'production') {
      console.log(`📨 Classroom invitation sent to user ${toUserId} for room ${pin}`);
    }
  });

  socket.on('classroom_start_game', ({ pin, currentTurnUserId }) => {
    const roomId = `classroom_${pin}`;
    const room = classroomRooms.get(roomId);
    if (room) {
      room.gameState = 'question';
      room.currentTurnUserId = currentTurnUserId || (room.players[0]?.id ?? null);
      room.currentQuestionIndex = 0;
    }
    io.to(roomId).emit('classroom_game_started', {
      pin,
      currentTurnUserId: room ? room.currentTurnUserId : currentTurnUserId,
      currentQuestionIndex: 0,
      quizData: room ? room.quizData : null
    });
  });

  socket.on('classroom_submit_turn', ({ pin, userId, userName, questionIndex, answerIndex, isCorrect, points, timedOut }) => {
    const roomId = `classroom_${pin}`;
    const room = classroomRooms.get(roomId);
    if (room) {
      const player = room.players.find(p => p.id === userId);
      if (player) {
        player.score = (player.score || 0) + (points || 0);
        player.streak = isCorrect ? (player.streak || 0) + 1 : 0;
        player.lastAnswerCorrect = isCorrect;
        player.lastAnswerPoints = points;
      }
      room.gameState = 'reveal';
    }

    io.to(roomId).emit('classroom_turn_result', {
      pin,
      userId,
      userName,
      questionIndex,
      answerIndex,
      isCorrect,
      points,
      timedOut: !!timedOut,
      players: room ? room.players : []
    });
  });

  socket.on('classroom_advance_turn', ({ pin, nextTurnUserId, nextQuestionIndex, isGameOver }) => {
    const roomId = `classroom_${pin}`;
    const room = classroomRooms.get(roomId);
    if (room) {
      room.currentTurnUserId = nextTurnUserId;
      room.currentQuestionIndex = nextQuestionIndex;
      room.gameState = isGameOver ? 'game_over' : 'question';
    }

    io.to(roomId).emit('classroom_turn_advanced', {
      pin,
      nextTurnUserId,
      nextQuestionIndex,
      isGameOver: !!isGameOver,
      players: room ? room.players : [],
      quizData: room ? room.quizData : null
    });
  });
  
  // ========== CLAN CHAT EVENTS ==========
  socket.on('join_clan_chat', (clanId) => {
    socket.join(`clan_${clanId}`);
    if (process.env.NODE_ENV !== 'production') {
      console.log(`💬 User ${socket.userId} joined clan chat: ${clanId}`);
    }
  });

  socket.on('send_clan_message', async ({ clanId, senderId, senderName, senderAvatar, senderRole, content }) => {
    if (!clanId || !senderId || !content?.trim()) return;
    
    try {
      // Import Class model dynamically to avoid circular deps
      const { Clan } = await import('./models/Class.js');
      const { invalidateClanDetailCache } = await import('./controllers/classController.js');

      let role = senderRole;
      let avatar = senderAvatar;
      const clan = await Clan.findOne({ clanId }).select('members leaderId').lean();
      if (clan) {
        const member = (clan.members || []).find(m => m.userId === senderId);
        if (!role && member) {
          role = member.role;
        }
        if (!avatar && member) {
          avatar = member.avatar;
        }
      }

      let senderBadge = null;
      try {
        const { User } = await import('./models/User.js');
        const userDoc = await User.findOne({ userId: senderId }).select('equippedBadgeId badges').lean();
        if (userDoc && userDoc.equippedBadgeId) {
          const eqBadge = (userDoc.badges || []).find(b => b.id === userDoc.equippedBadgeId);
          if (eqBadge) {
            senderBadge = {
              id: eqBadge.id,
              name: eqBadge.name,
              title: eqBadge.title || eqBadge.name,
              icon: eqBadge.icon,
              rarity: eqBadge.rarity || 'common'
            };
          }
        }
      } catch {
        // Ignore lookup errors
      }

      const message = {
        id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        senderId,
        senderName: senderName || 'Clan Member',
        senderAvatar: avatar || null,
        senderRole: role || 'member',
        senderBadge,
        content: content.trim().substring(0, 500), // Enforce max length
        createdAt: new Date()
      };
      
      // Add message and keep only last 100
      await Clan.updateOne(
        { clanId },
        {
          $push: {
            chatMessages: {
              $each: [message],
              $slice: -100 // Keep last 100 messages
            }
          }
        }
      );

      // Invalidate cache for clan detail
      invalidateClanDetailCache(clanId);

      // Broadcast to all clan members
      io.to(`clan_${clanId}`).emit('new_clan_message', message);

      if (process.env.NODE_ENV !== 'production') {
        console.log(`💬 Chat message in clan ${clanId} from ${senderName}`);
      }
    } catch (error) {
      console.error('❌ Failed to save clan message:', error.message);
      socket.emit('chat_error', { message: 'Failed to send message' });
    }
  });

  socket.on('edit_clan_message', async ({ clanId, messageId, newContent, userId }) => {
    if (!clanId || !messageId || !newContent?.trim() || !userId) return;

    try {
      const { Clan } = await import('./models/Class.js');
      const { invalidateClanDetailCache } = await import('./controllers/classController.js');
      const clan = await Clan.findOne({ clanId });
      if (!clan) return socket.emit('chat_error', { message: 'Clan not found' });

      const message = clan.chatMessages.find(m => m.id === messageId);
      if (!message) return socket.emit('chat_error', { message: 'Message not found' });

      // Sender can edit own, Leader & Elder can moderate
      const member = clan.members?.find(m => m.userId === userId);
      const isLeader = member?.role === 'leader' || clan.leaderId === userId;
      const isElder = member?.role === 'elder';
      const isSender = message.senderId === userId;

      if (!isSender && !isLeader && !isElder) {
        return socket.emit('chat_error', { message: 'Cannot edit this message' });
      }

      message.content = newContent.trim().substring(0, 500);
      message.isEdited = true;
      message.updatedAt = new Date();
      await clan.save();

      invalidateClanDetailCache(clanId);

      io.to(`clan_${clanId}`).emit('clan_message_edited', { 
        messageId, 
        newContent: message.content,
        isEdited: true,
        updatedAt: message.updatedAt
      });
    } catch (error) {
      console.error('❌ Failed to edit clan message:', error.message);
      socket.emit('chat_error', { message: 'Failed to edit message' });
    }
  });

  socket.on('delete_clan_message', async ({ clanId, messageId, userId }) => {
    if (!clanId || !messageId || !userId) return;

    try {
      const { Clan } = await import('./models/Class.js');
      const { invalidateClanDetailCache } = await import('./controllers/classController.js');
      const clan = await Clan.findOne({ clanId });
      if (!clan) return socket.emit('chat_error', { message: 'Clan not found' });

      const message = clan.chatMessages.find(m => m.id === messageId);
      if (!message) return socket.emit('chat_error', { message: 'Message not found' });

      // Sender can delete own, Leader and Elder can delete (moderate)
      const member = clan.members?.find(m => m.userId === userId);
      const isLeader = member?.role === 'leader' || clan.leaderId === userId;
      const isElder = member?.role === 'elder';
      const isSender = message.senderId === userId;
      
      if (!isLeader && !isElder && !isSender) {
        return socket.emit('chat_error', { message: 'Cannot delete this message' });
      }

      clan.chatMessages = clan.chatMessages.filter(m => m.id !== messageId);
      await clan.save();

      invalidateClanDetailCache(clanId);

      io.to(`clan_${clanId}`).emit('clan_message_deleted', { messageId });
    } catch (error) {
      console.error('❌ Failed to delete clan message:', error.message);
      socket.emit('chat_error', { message: 'Failed to delete message' });
    }
  });

  socket.on('leave_clan_chat', (clanId) => {
    socket.leave(`clan_${clanId}`);
    if (process.env.NODE_ENV !== 'production') {
      console.log(`💬 User ${socket.userId} left clan chat: ${clanId}`);
    }
  });

  // ISSUE: WebSocket didn't emit update when member kicked
  // FIX: Handle user_kicked_from_clan event from frontend
  socket.on('user_kicked_from_clan', ({ targetUserId, clanId, clanName }) => {
    if (targetUserId && clanId) {
      // Notify the kicked user if they're online
      io.to(targetUserId).emit('kicked_from_clan', {
        clanId,
        clanName,
        message: `You were removed from clan ${clanName}`
      });
      if (process.env.NODE_ENV !== 'production') {
        console.log(`🚪 User ${targetUserId} kicked from clan ${clanName}`);
      }
    }
  });
  // ========== TOURNAMENT LIVE ROOM & REAL-TIME EVENTS ==========
  socket.on('join_tournament', ({ tournamentId, isAdmin, user }) => {
    if (!tournamentId) return;
    const room = isAdmin ? `tournament_admin_${tournamentId}` : `tournament_${tournamentId}`;
    socket.join(room);
    if (process.env.NODE_ENV !== 'production') {
      console.log(`🏆 Socket ${socket.id} (${user?.name || 'User'}) joined tournament room ${room}`);
    }
  });

  socket.on('leave_tournament', ({ tournamentId, isAdmin }) => {
    if (!tournamentId) return;
    const room = isAdmin ? `tournament_admin_${tournamentId}` : `tournament_${tournamentId}`;
    socket.leave(room);
  });

  socket.on('tournament_progress_ping', ({ tournamentId, userId, userName, userAvatar, currentQuestion, totalQuestions, score, answersCount, status, timeElapsed }) => {
    if (!tournamentId || !userId) return;
    // Relay directly to admin live monitoring room
    io.to(`tournament_admin_${tournamentId}`).emit('tournament_live_update', {
      userId,
      userName: userName || 'Student',
      userAvatar: userAvatar || '',
      currentQuestion: Number(currentQuestion) || 1,
      totalQuestions: Number(totalQuestions) || 10,
      score: Number(score) || 0,
      answersCount: Number(answersCount) || 0,
      status: status || 'answering',
      timeElapsed: Number(timeElapsed) || 0,
      lastActive: Date.now()
    });
  });
  // ========== END TOURNAMENT ==========

  // ========== LIVE PRESENTATION MODE EVENTS ==========
  socket.on('join_presentation', ({ presentationId, clanId, role }) => {
    if (!presentationId) return;
    const room = clanId ? `pres_${clanId}_${presentationId}` : `pres_${presentationId}`;
    socket.join(room);
    if (role === 'teacher' && clanId) {
      io.to(`clan_${clanId}`).emit('live_presentation_started', {
        presentationId,
        clanId
      });
    }
  });

  socket.on('leave_presentation', ({ presentationId, clanId, role }) => {
    if (!presentationId) return;
    const room = clanId ? `pres_${clanId}_${presentationId}` : `pres_${presentationId}`;
    socket.leave(room);
    if (role === 'teacher' && clanId) {
      io.to(room).emit('live_presentation_ended', { presentationId, clanId });
      io.to(`clan_${clanId}`).emit('live_presentation_ended', { presentationId, clanId });
    }
  });

  socket.on('presentation_sync_slide', ({ presentationId, clanId, slideIndex, revealedCheckups }) => {
    if (!presentationId) return;
    const room = clanId ? `pres_${clanId}_${presentationId}` : `pres_${presentationId}`;
    socket.to(room).emit('presentation_slide_synced', {
      presentationId,
      slideIndex: Number(slideIndex) || 0,
      revealedCheckups: revealedCheckups || {}
    });
  });

  socket.on('presentation_submit_checkup', ({ presentationId, clanId, slideId, userId, userName, optionIndex }) => {
    if (!presentationId || !slideId || !userId) return;
    const room = clanId ? `pres_${clanId}_${presentationId}` : `pres_${presentationId}`;
    io.to(room).emit('presentation_checkup_response', {
      slideId,
      userId,
      userName: userName || 'Student',
      optionIndex: Number(optionIndex)
    });
  });

  socket.on('presentation_reveal_checkup', ({ presentationId, clanId, slideId, revealed }) => {
    if (!presentationId || !slideId) return;
    const room = clanId ? `pres_${clanId}_${presentationId}` : `pres_${presentationId}`;
    io.to(room).emit('presentation_checkup_revealed', {
      slideId,
      revealed: Boolean(revealed)
    });
  });

  socket.on('presentation_draw_stroke', ({ presentationId, clanId, slideId, stroke }) => {
    if (!presentationId || !stroke) return;
    const room = clanId ? `pres_${clanId}_${presentationId}` : `pres_${presentationId}`;
    socket.to(room).emit('presentation_stroke_added', { slideId, stroke });
  });

  socket.on('presentation_clear_board', ({ presentationId, clanId, slideId }) => {
    if (!presentationId) return;
    const room = clanId ? `pres_${clanId}_${presentationId}` : `pres_${presentationId}`;
    socket.to(room).emit('presentation_board_cleared', { slideId });
  });

  socket.on('presentation_highlight_element', ({ presentationId, clanId, slideId, elementId }) => {
    if (!presentationId) return;
    const room = clanId ? `pres_${clanId}_${presentationId}` : `pres_${presentationId}`;
    socket.to(room).emit('presentation_element_highlighted', { slideId, elementId });
  });

  socket.on('presentation_laser_move', ({ presentationId, clanId, x, y, active }) => {
    if (!presentationId) return;
    const room = clanId ? `pres_${clanId}_${presentationId}` : `pres_${presentationId}`;
    socket.to(room).emit('presentation_laser_synced', { x, y, active: Boolean(active) });
  });

  socket.on('presentation_reaction', ({ presentationId, clanId, userId, userName, type }) => {
    if (!presentationId || !userId) return;
    const room = clanId ? `pres_${clanId}_${presentationId}` : `pres_${presentationId}`;
    io.to(room).emit('presentation_reaction_received', {
      userId,
      userName: userName || 'Student',
      type: type || 'got_it',
      timestamp: Date.now()
    });
  });
  // ========== END LIVE PRESENTATION MODE ==========

  // ========== END CLAN CHAT ==========
  
  socket.on('disconnect', (reason) => {
    if (process.env.NODE_ENV !== 'production') {
      console.log('❌ Client disconnected:', socket.id, 'Reason:', reason);
    }
    
    // Clean up presence tracking
    const userId = socket.userId;
    if (userId && onlineUsers.has(userId)) {
      const sockets = onlineUsers.get(userId);
      sockets.delete(socket.id);
      
      // If no more connections for this user, they're offline
      if (sockets.size === 0) {
        onlineUsers.delete(userId);
        io.emit('user_offline', { userId });
        
        if (process.env.NODE_ENV !== 'production') {
          console.log(`👤 User ${userId} went offline (online: ${onlineUsers.size} users)`);
        }
      }
    }
  });
});

// Global Error Handler - Must be last
app.use((error, req, res, next) => {
  console.error('\n❌ === GLOBAL ERROR HANDLER ===');
  console.error('Path:', req.path);
  console.error('Method:', req.method);
  console.error('Error:', error.message);
  console.error('Name:', error.name);
  
  if (process.env.NODE_ENV === 'development') {
    console.error('Stack:', error.stack);
  }
  console.error('=== END GLOBAL ERROR ===\n');

  // Handle different error types
  let statusCode = error.statusCode || 500;
  let message = error.message || 'Internal server error';

  // Database errors
  if (error.name === 'MongoError' || error.name === 'MongoServerError' || error.name === 'MongooseError') {
    statusCode = 500;
    message = process.env.NODE_ENV === 'production' 
      ? 'A database error occurred. Please try again later.' 
      : `Database error: ${error.message}`;
  }

  // Validation errors
  if (error.name === 'ValidationError') {
    if (process.env.NODE_ENV !== 'production') {
      console.error('❌ Validation Error Details:', JSON.stringify(error.errors, null, 2));
    }
    statusCode = 400;
    message = 'Validation failed';
  }

  // JWT errors
  if (error.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
  }

  if (error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
  }

  // Ensure generic message for 500 in production
  if (statusCode === 500 && process.env.NODE_ENV === 'production') {
    message = 'An unexpected internal server error occurred. Please try again later.';
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV !== 'production' && { 
      error: error.message,
      stack: error.stack 
    })
  });
});

// Serve Static Files from the frontend build (client/dist after monorepo split)
const distPath = path.join(projectRoot, 'client', 'dist');
const publicPagesPath = path.join(distPath, 'pages');

// Try the generated public page before looking for static directories such as /quizzes.
app.get(/^\/([a-z][a-z-]*)\/?$/i, (req, res, next) => {
  const fileName = `${req.params[0].toLowerCase()}.html`;
  res.sendFile(fileName, { root: publicPagesPath }, (error) => {
    if (!error) return;
    if (error.status === 404) return next();
    next(error);
  });
});

app.use(express.static(distPath, {
  setHeaders: (res, filePath) => {
    const ext = path.extname(filePath);
    if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    } else if (ext === '.wasm') {
      res.setHeader('Content-Type', 'application/wasm');
    }
  }
}));

// 404 Handler for API routes
// Note: Express 5 / path-to-regexp v8+ requires named wildcards: {*name}
app.use('/api/{*path}', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'API Route not found',
    path: req.path
  });
});

// Single Page Application (SPA) routing - Must be AFTER API routes
// Note: Express 5 / path-to-regexp v8+ requires named wildcards: {*name}
app.get('{*path}', (req, res) => {
  res.sendFile(path.join(distPath, 'app.html'));
});

// Initialize DB
if (!isServerless) {
  if (!httpServer) {
    console.warn('⚠️  httpServer not initialized; running serverless mode.');
  } else {
    httpServer.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      // Connect to MongoDB eagerly on startup so the connection is warm and ready
      connectToDatabase().catch(err => {
        console.error('❌ [Database] Initial connection error:', err.message);
      });
      // Verify email configuration non-blocking
      verifyEmailService().catch(err => {
        console.warn('⚠️  [EmailService] Non-blocking startup check failed:', err.message);
      });
      // Periodically close and clean up expired Live Arena rooms
      const classroomCleanupTimer = setInterval(() => {
        cleanupExpiredClassroomRooms(app);
      }, 15_000);
      classroomCleanupTimer.unref?.();
    });
  }
}

export default app;
// Reload trigger: updated tournament participant schema with mixed avatar support
