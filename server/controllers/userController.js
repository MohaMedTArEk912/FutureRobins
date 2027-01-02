import { User } from '../models/User.js';
import { Attempt } from '../models/Attempt.js';
import { Badge } from '../models/Badge.js';
import { Challenge } from '../models/Challenge.js';
import { ShopItem } from '../models/ShopItem.js';
import { SkillTrackProgress } from '../models/SkillTrackProgress.js';
import { updateSkillTrackProgress, syncRoadmapProgress } from '../services/progressService.js';
import { getEnrichedUser } from '../services/userService.js';
import { evaluateAndAwardBadges } from '../services/badgeService.js';
import { escapeRegex } from '../utils/regexUtils.js';
import { getSharedRuntimeCache } from '../utils/vercelUtils.js';
import { isDemoUserId, isDemoReq, NON_DEMO_USER_FILTER } from '../utils/demoFilter.js';
import { emitRealtimeBackground } from '../utils/realtimeBroadcast.js';
import { sendGeneralAlertEmail, isDeliverableEmail } from '../services/emailService.js';

let localLeaderboardCache = { data: null, expiresAt: 0 };

export const updateUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const updates = { ...req.body };
    const isAdminCaller = req.user?.role === 'admin' || req.user?.isAdmin === true;

    // RBAC: Enforce that user can only modify their own profile unless admin
    if (req.user && req.user.userId !== userId && !isAdminCaller) {
      return res.status(403).json({ message: 'Forbidden: You can only update your own profile' });
    }
    
    // SECURITY: Prevent privilege escalation & immutable ID tampering
    delete updates.userId;
    delete updates._id;
    delete updates.password;

    // Only admins can assign/change roles (e.g. making a user a teacher)
    if (!isAdminCaller) {
      delete updates.role;
      delete updates.isAdmin;
      delete updates.xp;
      delete updates.totalScore;
      delete updates.totalAttempts;
      delete updates.totalTime;
      delete updates.level;
      delete updates.rank;
    } else if (updates.role !== undefined) {
      const allowedRoles = ['user', 'student', 'teacher', 'admin'];
      if (!allowedRoles.includes(updates.role)) {
        return res.status(400).json({ message: 'Invalid role specified' });
      }
    }

    if (updates.preferredLanguage !== undefined && updates.preferredLanguage !== null) {
      if (!['en', 'ar-EG'].includes(updates.preferredLanguage)) {
        return res.status(400).json({ message: 'Invalid preferredLanguage specified' });
      }
    }

    if (updates.gender !== undefined) {
      if (!['male', 'female'].includes(updates.gender)) {
        return res.status(400).json({ message: 'Invalid gender specified' });
      }
      if (updates.avatar && typeof updates.avatar === 'object') {
        updates.avatar = { ...updates.avatar, gender: updates.gender };
      } else {
        updates['avatar.gender'] = updates.gender;
      }
      delete updates.gender;
    } else if (updates.avatar?.gender !== undefined && !['male', 'female'].includes(updates.avatar.gender)) {
      return res.status(400).json({ message: 'Invalid avatar gender specified' });
    }

    const query = {
      $or: [
        { userId },
        { email: userId },
        ...(typeof userId === 'string' && /^[0-9a-fA-F]{24}$/.test(userId) ? [{ _id: userId }] : [])
      ]
    };

    const user = await User.findOneAndUpdate(
      query,
      { $set: updates },
      { new: true }
    ).select('-password');
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const updatedGender = user.avatar?.gender;
    if (updatedGender === 'male' || updatedGender === 'female') {
      res.cookie('fr_mascot_gender', updatedGender, {
        maxAge: 365 * 24 * 60 * 60 * 1000,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/'
      });
    }

    if (updates.role !== undefined) {
      const rolePayload = {
        userId: user.userId,
        role: user.role
      };
      emitRealtimeBackground(`user:${user.userId}`, 'user_role_updated', rolePayload);
      const io = req.app?.get?.('io');
      if (io) {
        io.to(user.userId).emit('user_role_updated', rolePayload);
      }
    }

    res.json(user);
  } catch (error) {
    res.status(500).json({
      message: error?.code === 11000 ? 'Email already in use by another user' : 'Error updating user',
      ...(process.env.NODE_ENV !== 'production' && { error: error.message })
    });
  }
};

export const deleteUser = async (req, res) => {
  try {
    const { userId } = req.params;
    
    if (!userId || userId === 'undefined') {
      return res.status(400).json({ message: 'Valid userId is required' });
    }

    const query = {
      $or: [
        { userId },
        { email: userId },
        ...(userId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: userId }] : [])
      ]
    };

    // Delete user
    const deletedUser = await User.findOneAndDelete(query);
    
    if (!deletedUser) {
      return res.status(404).json({ message: 'User not found' });
    }
    
    // Also delete all attempts by this user
    await Attempt.deleteMany({
      $or: [
        { userId: deletedUser.userId },
        { userEmail: deletedUser.email }
      ]
    });
    
    res.json({ message: 'User and associated attempts deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting user', error: error.message });
  }
};

export const getUserData = async (req, res) => {
  try {
    const userId = req.user.userId;

    // Automatically check and award any newly unlocked badges on profile / app load
    await evaluateAndAwardBadges(userId).catch(() => {});

    const isDemoCaller = isDemoUserId(userId);

    // Fetch user and all core data concurrently
    const [enrichedUser, attempts, badges, leaderboard, challenges, shopItems] = await Promise.all([
      getEnrichedUser(userId),
      Attempt.find({ userId }).sort({ completedAt: -1 }).lean(),
      Badge.find({}).lean(),
      User.find(
        {
          role: { $ne: 'admin' },
          isAdmin: { $ne: true },
          ...(isDemoCaller ? {} : NON_DEMO_USER_FILTER)
        },
        'userId name totalScore totalAttempts xp level streak lastLoginDate badges role avatar equippedBadgeId'
      )
        .sort({ totalScore: -1 })
        .limit(100)
        .lean(),
      Challenge.find({
        $or: [{ fromId: userId }, { toId: userId }]
      })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      ShopItem.find({}).lean()
    ]);

    if (!enrichedUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { password: _pw, ...user } = enrichedUser;
    if (!isDemoCaller && Array.isArray(user.friends)) {
      user.friends = user.friends.filter((fid) => !isDemoUserId(fid));
    }

    // Build friend / request participant list
    const friendIds = new Set([
      ...(user.friends || []),
      ...((user.friendRequests || []).map((r) => r.from)),
      ...((user.friendRequests || []).map((r) => r.to)),
    ].filter((fid) => Boolean(fid) && (isDemoCaller || !isDemoUserId(fid))));

    const friendDocs = friendIds.size > 0
      ? await User.find(
        { userId: { $in: Array.from(friendIds) } },
        'userId name totalScore totalAttempts xp level streak lastLoginDate badges role avatar equippedBadgeId'
      ).lean()
      : [];

    // Merge leaderboard + friends + current user into a single unique list
    const mergedUsersMap = new Map();
    [...leaderboard, ...friendDocs, user].forEach((u) => {
      if (u) mergedUsersMap.set(u.userId, u);
    });

    res.json({
      user, // Contains rank and skillTracks
      attempts,
      badges,
      users: Array.from(mergedUsersMap.values()),
      challenges,
      shopItems
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const searchUsers = async (req, res) => {
    try {
        const { query } = req.query;
        if (!query || query.length < 3) {
            return res.json([]);
        }
        
        const safeQuery = escapeRegex(query, 40);
        
        const isDemoCaller = isDemoReq(req);
        const users = await User.find({
            ...(isDemoCaller ? {} : NON_DEMO_USER_FILTER),
            $or: [
                { email: { $regex: safeQuery, $options: 'i' } },
                { name: { $regex: safeQuery, $options: 'i' } },
                { userId: { $regex: safeQuery, $options: 'i' } }
            ]
        }).limit(10).select('userId name email role avatar totalScore friends friendRequests clanId').lean();
        
        // Maps results to include relationship status relative to requester
        const results = users
            .filter(u => u.userId !== req.user.userId)
            .map(u => {
                let status = 'none'; // 'none', 'friend', 'pending_incoming', 'pending_outgoing'
                
                const isFriend = req.user.friends.includes(u.userId);
                
                if (isFriend) {
                    status = 'friend';
                }
                // Check if they sent me a request (incoming)
                else if (req.user.friendRequests.some(r => r.from === u.userId && r.status === 'pending')) {
                    status = 'pending_incoming';
                }
                // Check if I sent them a request (outgoing) - checking their friendRequests
                else if (u.friendRequests && u.friendRequests.some(r => r.from === req.user.userId && r.status === 'pending')) {
                    status = 'pending_outgoing';
                }

                return {
                    userId: u.userId,
                    name: u.name,
                    email: u.email,
                    role: u.role,
                    avatar: u.avatar,
                    clanId: u.clanId,
                    totalScore: u.totalScore,
                    relationship: status
                };
            });

        res.json(results);
    } catch (error) {
        res.status(500).json({ message: 'Error searching users', error: error.message });
    }
};

export const sendFriendRequest = async (req, res) => {
    try {
      const { targetUserId } = req.body;
      const requesterId = req.user.userId;
  
      if (targetUserId === requesterId) {
        return res.status(400).json({ message: 'Cannot friend yourself' });
      }
  
      const targetUser = await User.findOne({ userId: targetUserId });
      if (!targetUser) {
        return res.status(404).json({ message: 'User not found' });
      }
  
      // Check if already friends or requested
      const existingRequest = targetUser.friendRequests.find(r => r.from === requesterId && r.status === 'pending');
      if (existingRequest) {
        return res.status(400).json({ message: 'Request already sent' });
      }
      
      // Check if already friends (checking ID in array of strings)
      if (targetUser.friends.map(f => String(f)).includes(requesterId)) {
          return res.status(400).json({ message: 'Already friends' });
      }
  
      targetUser.friendRequests.push({
        from: requesterId,
        to: targetUserId,
        status: 'pending'
      });
  
      await targetUser.save();
      
      // Socket emission should be handled where io is available or via events.
      // For refactor, we might separate IO or pass it? 
      // Ideally, controllers shouldn't depend on global `io`.
      // We will export a setIO function or similar pattern later if needed.
      // For now, we will OMIT specific socket emission here to keep it pure, 
      // OR we need to import `io` if it was exported, but it wasn't.
      // RECOMMENDATION: Setup an event emitter or import a singleton.
      
      // START TEMP FIX: Importing io if we can, or just omitting real-time for this refactor step 
      // and noting it. The original code used `io` from closure.
      // We will skip `io` calls in controllers for this pass and fix it in index.js by attaching io to req or global.
      
      const friendReqPayload = { from: req.user.name, fromId: requesterId };
      emitRealtimeBackground(`user:${targetUserId}`, 'friend_request', friendReqPayload);
      if (req.app.get('io')) {
          req.app.get('io').to(targetUserId).emit('friend_request', friendReqPayload);
      }
  
      res.json({ message: 'Friend request sent' });
    } catch (error) {
      res.status(500).json({ message: 'Error sending friend request', error: error.message });
    }
  };

export const respondToFriendRequest = async (req, res) => {
    try {
      const { fromUserId, action } = req.body; // action: 'accept' | 'reject'
      const user = req.user;
  
      const requestIndex = user.friendRequests.findIndex(r => r.from === fromUserId && r.status === 'pending');
      if (requestIndex === -1) {
        return res.status(404).json({ message: 'Request not found' });
      }
  
      if (action === 'accept') {
        user.friends.push(fromUserId);
        user.friendRequests[requestIndex].status = 'accepted';
        
        // Update the other user as well
        const sender = await User.findOne({ userId: fromUserId });
        if (sender) {
          sender.friends.push(user.userId);
          await sender.save();
          
          const acceptedPayload = {
            userName: user.name,
            userId: user.userId
          };
          emitRealtimeBackground(`user:${fromUserId}`, 'friend_request_accepted', acceptedPayload);
          if (req.app.get('io')) {
             req.app.get('io').to(fromUserId).emit('friend_request_accepted', acceptedPayload);
          }
        }
      } else {
        user.friendRequests[requestIndex].status = 'rejected';
         user.friendRequests.splice(requestIndex, 1);
      }
  
      await user.save();
      res.json({ message: `Friend request ${action}ed` });
    } catch (error) {
      res.status(500).json({ message: 'Error responding to request', error: error.message });
    }
  };

export const getUserRoadmapProgress = async (req, res) => {
    try {
        const { userId, trackId } = req.params;
        const progress = await syncRoadmapProgress(userId, trackId);
        res.json(progress || { completedModules: [], unlockedModules: [] });
    } catch (error) {
        res.status(500).json({ message: 'Error fetching user progress', error: error.message });
    }
};

export const updateUserRoadmapProgress = async (req, res) => {
    try {
        const { userId, trackId } = req.params;
        const { completedModules, unlockedModules } = req.body;
        
        // Use central service to update and sync
        // Note: We pass the arrays directly. If they are undefined in body, the service treats them as null (no change).
        // But the admin UI likely sends the whole state.
        
        // Dynamic import if needed or top-level import. Since we are in ES modules, top-level is preferred but I will use the service imported.
        // I need to add the import at the top of the file separately. 
        // For this tool usage, I will just call the function assuming I added the import in a separate step or I'll implement logic here.
        // Actually, let's use the tool to rewrite the file cleanly.
        
        // WAIT: I cannot add imports easily with this chunk tool without context. 
        // I will implement the calls but I MUST add the import. 
        // I'll assume I will add `import { updateSkillTrackProgress } from '../services/progressService.js';` at the top.
        
        const progress = await updateSkillTrackProgress(userId, trackId, completedModules, unlockedModules);
        
        res.json(progress);
    } catch (error) {
        res.status(500).json({ message: 'Error updating user progress', error: error.message });
    }
};

export const getPublicLeaderboard = async (req, res) => {
    try {
        const now = Date.now();
        if (localLeaderboardCache.data && now < localLeaderboardCache.expiresAt) {
            res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
            return res.json(localLeaderboardCache.data);
        }

        const runtimeCache = getSharedRuntimeCache('leaderboard');
        if (runtimeCache) {
            try {
                const cached = await runtimeCache.get('top-100');
                if (Array.isArray(cached)) {
                    localLeaderboardCache = { data: cached, expiresAt: now + 10000 };
                    res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
                    return res.json(cached);
                }
            } catch {
                // Fall back cleanly to DB query if Runtime Cache is unavailable
            }
        }

        const users = await User.find(
            {
                role: { $ne: 'admin' },
                isAdmin: { $ne: true },
                ...NON_DEMO_USER_FILTER
            },
            'userId name totalScore totalAttempts xp level streak lastLoginDate badges role avatar equippedBadgeId'
        )
            .sort({ totalScore: -1 })
            .limit(100)
            .lean();

        localLeaderboardCache = { data: users, expiresAt: now + 10000 };
        if (runtimeCache) {
            await runtimeCache.set('top-100', users, { ttl: 15, name: 'public-leaderboard' }).catch(() => {});
        }

        res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
        res.json(users);
    } catch (error) {
        console.error('Error fetching public leaderboard:', error);
        res.status(500).json({ message: 'Error fetching leaderboard', error: error.message });
    }
};

export const getPublicUserProfile = async (req, res) => {
    try {
        const { userId } = req.params;
        const currentUserId = req.user?.userId;

        if (!userId) {
            return res.status(400).json({ message: 'User ID is required' });
        }

        const query = {
            $or: [
                { userId },
                ...(userId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: userId }] : [])
            ]
        };

        const targetUser = await User.findOne(query)
            .select('userId name role totalScore totalAttempts totalTime xp level streak lastLoginDate avatar badges equippedBadgeId friends friendRequests clanId createdAt skillTracks')
            .lean();

        if (!targetUser || (!isDemoUserId(currentUserId) && isDemoUserId(targetUser.userId))) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Rank calculation among non-admins (and non-demo users for real users)
        const rank = await User.countDocuments({
            role: { $ne: 'admin' },
            isAdmin: { $ne: true },
            ...(isDemoUserId(currentUserId) ? {} : NON_DEMO_USER_FILTER),
            totalScore: { $gt: targetUser.totalScore || 0 }
        }) + 1;

        // Fetch recent 25 public attempts
        const attempts = await Attempt.find({ userId: targetUser.userId })
            .sort({ completedAt: -1 })
            .limit(25)
            .select('attemptId quizId quizTitle score totalQuestions percentage timeTaken completedAt passed')
            .lean();

        // GitHub-Style 365-day Activity Heatmap
        const oneYearAgo = new Date();
        oneYearAgo.setDate(oneYearAgo.getDate() - 365);

        const activityAgg = await Attempt.aggregate([
            {
                $match: {
                    userId: targetUser.userId,
                    completedAt: { $gte: oneYearAgo }
                }
            },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } },
                    count: { $sum: 1 },
                    avgPercentage: { $avg: '$percentage' },
                    totalScore: { $sum: '$score' }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        const activityHeatmap = {};
        let totalYearAttempts = 0;
        activityAgg.forEach(a => {
            activityHeatmap[a._id] = {
                count: a.count,
                avgPercentage: Math.round(a.avgPercentage || 0),
                totalScore: a.totalScore
            };
            totalYearAttempts += a.count;
        });

        // Compute relationship with requesting user
        let relationship = 'none'; // 'self' | 'friend' | 'pending_outgoing' | 'pending_incoming' | 'none'
        if (currentUserId) {
            if (currentUserId === targetUser.userId) {
                relationship = 'self';
            } else if (targetUser.friends?.includes(currentUserId) || (req.user?.friends || []).includes(targetUser.userId)) {
                relationship = 'friend';
            } else if (targetUser.friendRequests?.some(r => r.from === currentUserId && r.status === 'pending')) {
                relationship = 'pending_outgoing';
            } else if ((req.user?.friendRequests || []).some(r => r.from === targetUser.userId && r.status === 'pending')) {
                relationship = 'pending_incoming';
            }
        }

        // Hide sensitive/internal friend request details before sending
        const { password, friendRequests, ...safeUser } = targetUser;

        res.json({
            user: {
                ...safeUser,
                rank,
                badgesCount: targetUser.badges?.length || 0
            },
            attempts,
            activityHeatmap,
            totalYearAttempts,
            relationship
        });
    } catch (error) {
        console.error('Error fetching public user profile:', error);
        res.status(500).json({ message: 'Error fetching user profile', error: error.message });
    }
};

/**
 * Awards capped real Quiz Platform XP for completed Secret Arcade runs.
 * Guarded by per-run (max 150 XP) and per-day (max 500 XP) anti-abuse limits.
 */
export const claimArcadeXp = async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ message: 'Authentication required' });
        }

        const { mode, durationSeconds = 0, score = 0, arcadeXpEarned = 0 } = req.body || {};
        if (!['hunt', 'harvest', 'smash', 'dash'].includes(mode)) {
            return res.status(400).json({ message: 'Invalid arcade mode' });
        }

        const safeDuration = Math.max(0, Math.min(3600, Math.floor(Number(durationSeconds) || 0)));
        const safeScore = Math.max(0, Math.min(500000, Math.floor(Number(score) || 0)));
        const safeArcadeXp = Math.max(0, Math.min(20000, Math.floor(Number(arcadeXpEarned) || 0)));

        // Derive a fair, capped platform XP conversion (max 150 XP per run, 500 XP per UTC day)
        const MAX_RUN_PLATFORM_XP = 150;
        const MAX_DAILY_PLATFORM_XP = 500;

        // Require meaningful gameplay (> 4s or score >= 25) to earn platform XP
        const rawCandidate = (safeDuration >= 4 || safeScore >= 25)
            ? Math.min(
                MAX_RUN_PLATFORM_XP,
                Math.floor(safeArcadeXp * 0.35) + Math.min(30, Math.floor(safeDuration / 8))
            )
            : 0;

        const user = await User.findOne({ userId });
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const todayKey = new Date().toISOString().slice(0, 10);
        const earnedToday = user.arcadeXpDailyDate === todayKey ? (user.arcadeXpDailyEarned || 0) : 0;
        const remainingDaily = Math.max(0, MAX_DAILY_PLATFORM_XP - earnedToday);
        const awardedPlatformXp = Math.max(0, Math.min(rawCandidate, remainingDaily));

        user.arcadeXpDailyDate = todayKey;
        user.arcadeXpDailyEarned = earnedToday + awardedPlatformXp;

        const prevStats = user.arcadeStats || {};
        user.arcadeStats = {
            bestHuntSeconds: mode === 'hunt'
                ? Math.max(prevStats.bestHuntSeconds || 0, safeDuration)
                : (prevStats.bestHuntSeconds || 0),
            bestHuntScore: mode === 'hunt'
                ? Math.max(prevStats.bestHuntScore || 0, safeScore)
                : (prevStats.bestHuntScore || 0),
            bestHarvestScore: mode === 'harvest'
                ? Math.max(prevStats.bestHarvestScore || 0, safeScore)
                : (prevStats.bestHarvestScore || 0),
            bestSmashScore: mode === 'smash'
                ? Math.max(prevStats.bestSmashScore || 0, safeScore)
                : (prevStats.bestSmashScore || 0),
            bestDashDistance: mode === 'dash'
                ? Math.max(prevStats.bestDashDistance || 0, safeScore)
                : (prevStats.bestDashDistance || 0),
            totalArcadeXp: (prevStats.totalArcadeXp || 0) + safeArcadeXp
        };

        if (awardedPlatformXp > 0) {
            user.xp = (user.xp || 0) + awardedPlatformXp;
            user.level = 1 + Math.floor(Math.max(0, user.xp) / 1000);
        }

        await user.save();

        res.json({
            awardedPlatformXp,
            dailyEarned: user.arcadeXpDailyEarned,
            dailyCap: MAX_DAILY_PLATFORM_XP,
            dailyRemaining: Math.max(0, MAX_DAILY_PLATFORM_XP - user.arcadeXpDailyEarned),
            xp: user.xp,
            level: user.level,
            arcadeStats: user.arcadeStats
        });
    } catch (error) {
        console.error('Error claiming arcade XP:', error);
        res.status(500).json({ message: 'Failed to sync arcade XP' });
    }
};

const VALID_WORKSPACE_SCOPES = new Set(['admin', 'teacher']);
const VALID_BENTO_TIERS = new Set(['sm', 'md', 'lg', 'xl']);

const sanitizeWorkspaceLayoutPayload = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const mode = raw.mode === 'manual' ? 'manual' : 'smart';
    const order = Array.isArray(raw.order)
        ? raw.order
            .filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 64)
            .slice(0, 40)
        : [];
    const clicks = {};
    if (raw.clicks && typeof raw.clicks === 'object') {
        for (const [id, val] of Object.entries(raw.clicks).slice(0, 40)) {
            if (typeof id === 'string' && id.length <= 64 && typeof val === 'number' && Number.isFinite(val) && val > 0) {
                clicks[id] = Math.min(9999, Math.floor(val));
            }
        }
    }
    const sizes = {};
    if (raw.sizes && typeof raw.sizes === 'object') {
        for (const [id, tier] of Object.entries(raw.sizes).slice(0, 40)) {
            if (typeof id === 'string' && id.length <= 64 && VALID_BENTO_TIERS.has(tier)) {
                sizes[id] = tier;
            }
        }
    }
    const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
        ? Math.floor(raw.updatedAt)
        : Date.now();
    return { v: 1, mode, order, clicks, sizes, updatedAt };
};

export const getWorkspaceLayout = async (req, res) => {
    try {
        const scope = String(req.params.scope || '').toLowerCase();
        if (!VALID_WORKSPACE_SCOPES.has(scope)) {
            return res.status(400).json({ message: 'Invalid workspace scope' });
        }
        const user = await User.findOne({ userId: req.user.userId })
            .select('workspaceLayouts')
            .lean();
        const layout = user?.workspaceLayouts?.[scope] || null;
        return res.json({ layout });
    } catch (error) {
        console.error('Error fetching workspace layout:', error);
        return res.status(500).json({ message: 'Failed to load workspace layout' });
    }
};

export const saveWorkspaceLayout = async (req, res) => {
    try {
        const scope = String(req.params.scope || '').toLowerCase();
        if (!VALID_WORKSPACE_SCOPES.has(scope)) {
            return res.status(400).json({ message: 'Invalid workspace scope' });
        }
        const sanitized = sanitizeWorkspaceLayoutPayload(req.body?.layout ?? req.body);
        if (!sanitized) {
            return res.status(400).json({ message: 'Invalid layout payload' });
        }
        await User.updateOne(
            { userId: req.user.userId },
            { $set: { [`workspaceLayouts.${scope}`]: sanitized } }
        );
        return res.json({ layout: sanitized });
    } catch (error) {
        console.error('Error saving workspace layout:', error);
        return res.status(500).json({ message: 'Failed to save workspace layout' });
    }
};

/**
 * Admin Outreach: Send email reminders (quiz, tournament, daily challenge, or custom)
 * to all users, users in a specific track, or specific userIds.
 */
export const sendAdminReminder = async (req, res) => {
    try {
        const { title, message, targetType = 'all', trackId, userIds = [], ctaLabel, ctaUrl } = req.body || {};
        if (!title || !String(title).trim() || !message || !String(message).trim()) {
            return res.status(400).json({ message: 'Title and message are required' });
        }

        const query = { ...NON_DEMO_USER_FILTER, role: { $ne: 'admin' } };
        if (targetType === 'track') {
            if (!trackId) {
                return res.status(400).json({ message: 'Please select a target track.' });
            }
            query.$or = [{ primaryTrackId: trackId }, { unlockedTracks: trackId }];
        } else if (targetType === 'selected') {
            const cleanIds = Array.isArray(userIds) ? userIds.filter(Boolean) : [];
            if (cleanIds.length === 0) {
                return res.status(400).json({ message: 'Please select at least one player.' });
            }
            query.userId = { $in: cleanIds };
        }

        const recipients = await User.find(query).select('userId name email').lean();
        const deliverable = recipients.filter((u) => u.email && isDeliverableEmail(u.email));

        let sent = 0;
        let failed = 0;
        const senderName = req.user?.name || 'Quiz Platform Admin';
        const safeLink = typeof ctaUrl === 'string' && ctaUrl.trim() ? ctaUrl.trim() : '/';

        for (const u of deliverable) {
            try {
                const mailRes = await sendGeneralAlertEmail({
                    email: u.email,
                    recipientName: u.name || 'Player',
                    senderName,
                    title: String(title).trim(),
                    message: String(message).trim(),
                    link: safeLink,
                    ctaLabel: ctaLabel ? String(ctaLabel).trim() : 'Open Quiz Platform →'
                });
                if (mailRes && mailRes.success === false) {
                    failed++;
                } else {
                    sent++;
                }
            } catch {
                failed++;
            }
        }

        return res.json({
            success: true,
            totalMatched: recipients.length,
            deliverableCount: deliverable.length,
            sent,
            failed
        });
    } catch (error) {
        console.error('Error sending admin reminder:', error);
        return res.status(500).json({ message: 'Failed to send reminder emails', error: error.message });
    }
};
