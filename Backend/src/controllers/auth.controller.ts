import { Request, Response, NextFunction } from 'express';
import User from '../models/user.model.js';
import { customError } from '../middlewares/errorMiddleware.js';
import { getLiveCurrentStreak } from '../services/streaks.js';
import { serializeAuthenticatedUser } from '../services/authenticatedUser.js';
import { createMobileSession } from '../services/mobileSessions.service.js';

/**
 * Gives the native app a session for the local owner. The app has no
 * sign-in, and push notifications need a session to store their token.
 */
export async function startMobileSession(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { user } = res.locals;
    const session = await createMobileSession(user._id.toString());
    const responseUser = serializeAuthenticatedUser(user);
    responseUser.stats.currentStreak = getLiveCurrentStreak(
      user.stats?.currentStreak ?? 0,
      user.stats?.lastStreakDate ?? null,
      user.settings?.timezone || 'UTC',
      user.settings?.dayStartHour
    );
    return res.status(200).json({ user: responseUser, session });
  } catch (error) {
    return next(error as customError);
  }
}

export async function verifyToken(_req: Request, res: Response) {
  res.status(200).json({
    valid: true,
    user: serializeAuthenticatedUser(res.locals.user),
  });
}

// Public stats endpoint for homepage/register page
export async function getPublicStats(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const Log = (await import('../models/log.model.js')).default;

    const [totalUsers, totalLogs, totalXpAgg] = await Promise.all([
      User.countDocuments(),
      Log.countDocuments(),
      User.aggregate([
        {
          $group: {
            _id: null,
            totalXp: { $sum: '$stats.userXp' },
          },
        },
      ]),
    ]);

    res.status(200).json({
      totalUsers,
      totalLogs,
      totalXp: totalXpAgg[0]?.totalXp || 0,
    });
  } catch (error) {
    return next(error as customError);
  }
}
