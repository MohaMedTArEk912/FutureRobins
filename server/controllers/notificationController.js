import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { sendGeneralAlertEmail, isDeliverableEmail } from '../services/emailService.js';
import { runInBackground } from '../utils/vercelUtils.js';
import { emitRealtimeBackground } from '../utils/realtimeBroadcast.js';
import crypto from 'crypto';

const EMAIL_ALERT_TYPES = new Set(['homework_alert', 'challenge', 'system', 'class_assigned']);

const STUDENT_ONLY_TYPES = new Set([
  'new_quiz',
  'homework_alert',
  'class_invite',
  'request_approved',
  'request_rejected',
  'tournament_invite'
]);

const TEACHER_ONLY_TYPES = new Set([
  'class_join_request',
  'class_member_joined',
  'class_assigned'
]);

const ADMIN_ONLY_TYPES = new Set([
  'track_request',
  're_request',
  'review_pending',
  'tournament_request'
]);

/**
 * Normalize a user object or role string into 'admin' | 'teacher' | 'student'
 */
export const normalizeNotificationRole = (userOrRole) => {
  if (!userOrRole) return 'student';
  if (typeof userOrRole === 'object') {
    if (userOrRole.role === 'admin' || userOrRole.isAdmin === true) return 'admin';
    if (userOrRole.role === 'teacher') return 'teacher';
    return 'student';
  }
  const clean = String(userOrRole).toLowerCase().trim();
  if (clean === 'admin') return 'admin';
  if (clean === 'teacher') return 'teacher';
  return 'student';
};

/**
 * Infer intended role for both explicit and legacy DB notifications
 */
export const inferNotificationRecipientRole = (notif) => {
  const explicit = notif?.recipientRole;
  if (explicit === 'admin' || explicit === 'teacher' || explicit === 'student') {
    return explicit;
  }

  const type = String(notif?.type || '');
  const link = String(notif?.link || '').trim();

  if (ADMIN_ONLY_TYPES.has(type) || link.startsWith('/admin')) {
    return 'admin';
  }

  if (
    TEACHER_ONLY_TYPES.has(type) ||
    link.startsWith('/teacher') ||
    link.startsWith('/?section=')
  ) {
    return 'teacher';
  }

  if (
    STUDENT_ONLY_TYPES.has(type) ||
    link.startsWith('/quizzes') ||
    link.startsWith('/quiz/') ||
    link.startsWith('/tracks') ||
    link.startsWith('/classes') ||
    link.startsWith('/clans') ||
    link.startsWith('/tournaments')
  ) {
    return 'student';
  }

  return 'all';
};

/**
 * Check whether a notification document belongs in a specific user's inbox for their current active role
 */
export const isNotificationVisibleToUser = (notif, userId, callerRole) => {
  if (!notif || !userId) return false;

  // Never show notifications explicitly dismissed by this user
  if (Array.isArray(notif.dismissedBy) && notif.dismissedBy.includes(userId)) {
    return false;
  }

  // Recipient match check
  const isBroadcast = notif.recipientId === 'all';
  if (!isBroadcast && notif.recipientId !== userId) {
    return false;
  }

  // Prevent broadcast self-echo (e.g. a user seeing their own broadcast submission)
  if (isBroadcast && notif.senderId && notif.senderId === userId) {
    return false;
  }

  const intendedRole = inferNotificationRecipientRole(notif);
  if (intendedRole !== 'all' && intendedRole !== callerRole) {
    return false;
  }

  return true;
};

/**
 * Helper to create a notification in DB and emit via socket io to the exact recipient / role room
 */
export const createAndSendNotification = async (appOrIo, data) => {
  try {
    const notificationId = `notif_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const resolvedRole = inferNotificationRecipientRole(data);

    const newNotification = new Notification({
      notificationId,
      recipientId: data.recipientId || 'all',
      recipientRole: resolvedRole,
      senderId: data.senderId || 'system',
      senderName: data.senderName || 'System',
      type: data.type || 'system',
      title: data.title,
      message: data.message,
      note: data.note || '',
      link: data.link || '',
      metadata: data.metadata || {},
      readBy: [],
      dismissedBy: [],
      isRead: false,
      createdAt: new Date()
    });

    await newNotification.save();

    // Socket IO role-scoped broadcast or direct user room notification
    let io = null;
    if (appOrIo) {
      if (typeof appOrIo.get === 'function') {
        io = appOrIo.get('io');
      } else if (typeof appOrIo.emit === 'function') {
        io = appOrIo;
      }
    }

    const payload = newNotification.toObject();

    // Supabase Realtime broadcast (works on Vercel serverless functions)
    if (newNotification.recipientId === 'all') {
      if (resolvedRole === 'admin' || resolvedRole === 'teacher' || resolvedRole === 'student') {
        emitRealtimeBackground(`role:${resolvedRole}`, 'new_notification', payload);
      } else {
        emitRealtimeBackground('notifications:all', 'new_notification', payload);
      }
    } else {
      emitRealtimeBackground(`user:${newNotification.recipientId}`, 'new_notification', payload);
    }

    if (io) {
      if (newNotification.recipientId === 'all') {
        if (resolvedRole === 'admin' || resolvedRole === 'teacher' || resolvedRole === 'student') {
          io.to(`role:${resolvedRole}`).emit('new_notification', payload);
        } else {
          io.emit('new_notification', payload);
        }
      } else {
        io.to(newNotification.recipientId).emit('new_notification', payload);
      }
    }

    const recipientId = newNotification.recipientId;
    if (
      recipientId &&
      recipientId !== 'all' &&
      !data.skipEmail &&
      EMAIL_ALERT_TYPES.has(newNotification.type)
    ) {
      runInBackground((async () => {
        const recipient = await User.findOne({ userId: recipientId })
          .select('email name role isAdmin')
          .lean();
        if (!recipient || !isDeliverableEmail(recipient.email)) return;

        const recipientRoleNow = normalizeNotificationRole(recipient);
        if (resolvedRole !== 'all' && recipientRoleNow !== resolvedRole) return;

        await sendGeneralAlertEmail({
          email: recipient.email,
          recipientName: recipient.name || recipientId,
          senderName: newNotification.senderName || 'Quiz Platform',
          title: newNotification.title,
          message: newNotification.message,
          link: newNotification.link || '/'
        });
      })(), `notification-email:${newNotification.notificationId}`);
    }

    return newNotification;
  } catch (error) {
    console.error('❌ Error creating notification:', error);
    return null;
  }
};

/**
 * GET /api/notifications
 * Get notifications strictly scoped to current user AND their active role
 */
export const getNotifications = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const callerRole = normalizeNotificationRole(req.user);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);

    // Fetch candidate records and apply strict role + legacy inference filtering
    const candidates = await Notification.find({
      dismissedBy: { $ne: userId },
      $or: [
        { recipientId: userId },
        {
          recipientId: 'all',
          senderId: { $ne: userId },
          $or: [
            { recipientRole: callerRole },
            { recipientRole: 'all' },
            { recipientRole: { $exists: false } }
          ]
        }
      ]
    })
      .sort({ createdAt: -1 })
      .limit(limit * 3)
      .lean();

    const formatted = (candidates || [])
      .filter(notif => isNotificationVisibleToUser(notif, userId, callerRole))
      .slice(0, limit)
      .map(notif => {
        const isReadForUser = notif.recipientId === 'all'
          ? (Array.isArray(notif.readBy) && notif.readBy.includes(userId))
          : (notif.isRead || (Array.isArray(notif.readBy) && notif.readBy.includes(userId)));

        return {
          ...notif,
          recipientRole: inferNotificationRecipientRole(notif),
          isRead: Boolean(isReadForUser)
        };
      });

    res.json({ success: true, notifications: formatted, role: callerRole });
  } catch (error) {
    console.error('❌ Error fetching notifications:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch notifications', error: error.message });
  }
};

/**
 * GET /api/notifications/unread-count
 * Strictly counts unread notifications visible to the user's current role
 */
export const getUnreadCount = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const callerRole = normalizeNotificationRole(req.user);

    const unreadCandidates = await Notification.find({
      dismissedBy: { $ne: userId },
      $or: [
        { recipientId: userId, isRead: false, readBy: { $ne: userId } },
        {
          recipientId: 'all',
          senderId: { $ne: userId },
          readBy: { $ne: userId },
          $or: [
            { recipientRole: callerRole },
            { recipientRole: 'all' },
            { recipientRole: { $exists: false } }
          ]
        }
      ]
    })
      .select('recipientId recipientRole senderId type link dismissedBy readBy isRead')
      .lean();

    const unreadCount = (unreadCandidates || []).filter(notif =>
      isNotificationVisibleToUser(notif, userId, callerRole)
    ).length;

    res.json({ success: true, count: unreadCount, role: callerRole });
  } catch (error) {
    console.error('❌ Error getting unread notification count:', error);
    res.status(500).json({ success: false, message: 'Failed to get unread count', error: error.message });
  }
};

/**
 * PUT /api/notifications/:id/read
 */
export const markAsRead = async (req, res) => {
  try {
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const notification = await Notification.findOne({
      $or: [{ notificationId: id }, ...(id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: id }] : [])]
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (notification.recipientId === userId) {
      notification.isRead = true;
    }

    if (!notification.readBy) {
      notification.readBy = [];
    }
    if (!notification.readBy.includes(userId)) {
      notification.readBy.push(userId);
    }

    await notification.save();

    res.json({ success: true, message: 'Marked as read' });
  } catch (error) {
    console.error('❌ Error marking notification as read:', error);
    res.status(500).json({ success: false, message: 'Failed to update notification', error: error.message });
  }
};

/**
 * PUT /api/notifications/read-all
 */
export const markAllAsRead = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const callerRole = normalizeNotificationRole(req.user);

    const unreadCandidates = await Notification.find({
      dismissedBy: { $ne: userId },
      $or: [
        { recipientId: userId, isRead: false, readBy: { $ne: userId } },
        {
          recipientId: 'all',
          senderId: { $ne: userId },
          readBy: { $ne: userId }
        }
      ]
    })
      .select('_id recipientId recipientRole senderId type link dismissedBy')
      .lean();

    const visibleDocs = (unreadCandidates || []).filter(notif =>
      isNotificationVisibleToUser(notif, userId, callerRole)
    );

    const directIds = visibleDocs.filter(n => n.recipientId === userId).map(n => n._id);
    const broadcastIds = visibleDocs.filter(n => n.recipientId === 'all').map(n => n._id);

    if (directIds.length > 0) {
      await Notification.updateMany(
        { _id: { $in: directIds } },
        { $set: { isRead: true }, $addToSet: { readBy: userId } }
      );
    }

    if (broadcastIds.length > 0) {
      await Notification.updateMany(
        { _id: { $in: broadcastIds } },
        { $addToSet: { readBy: userId } }
      );
    }

    res.json({ success: true, message: 'All role notifications marked as read' });
  } catch (error) {
    console.error('❌ Error marking all notifications as read:', error);
    res.status(500).json({ success: false, message: 'Failed to update notifications', error: error.message });
  }
};

/**
 * DELETE /api/notifications/:id
 * Direct notifications are deleted; role/global broadcasts are dismissed only for the calling user
 */
export const deleteNotification = async (req, res) => {
  try {
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const notification = await Notification.findOne({
      $or: [{ notificationId: id }, ...(id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: id }] : [])]
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (notification.recipientId === 'all') {
      await Notification.updateOne(
        { _id: notification._id },
        { $addToSet: { dismissedBy: userId, readBy: userId } }
      );
      return res.json({ success: true, message: 'Notification dismissed for user' });
    }

    if (notification.recipientId !== userId && req.user?.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Permission denied' });
    }

    await notification.deleteOne();

    res.json({ success: true, message: 'Notification removed' });
  } catch (error) {
    console.error('❌ Error deleting notification:', error);
    res.status(500).json({ success: false, message: 'Failed to delete notification', error: error.message });
  }
};
