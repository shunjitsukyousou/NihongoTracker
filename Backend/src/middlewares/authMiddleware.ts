import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import User from '../models/user.model.js';
import ApiKey from '../models/apiKey.model.js';
import MobileSession from '../models/mobileSession.model.js';
import { customError } from '../middlewares/errorMiddleware.js';
import { apiError } from '../i18n/errorCodes.js';
import { decodedJWT } from '../types.js';
import { getLocalOwnerId } from '../services/localOwner.js';

function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function loadAndValidateUser(userId: string) {
  const user = await User.findById(userId).select('-password');

  // Auto-expire manually-granted patreon tiers
  if (
    user?.patreon?.manualTierExpiry &&
    new Date() > user.patreon.manualTierExpiry
  ) {
    user.patreon.tier = null;
    user.patreon.isActive = false;
    user.patreon.manualTierExpiry = undefined;
    await user.save();
  }

  if (user?.moderation?.banned) {
    throw apiError(
      'auth.banned',
      403,
      user.moderation?.banReason || 'Your account has been banned'
    );
  }

  return user;
}

/**
 * Finds the user for a request. The app has no sign-in, so a request without
 * valid credentials acts as the local owner. A valid API key or mobile session
 * still identifies its own user.
 */
async function authenticateRequest(req: Request, res: Response) {
  const apiKeyHeader = req.headers['x-api-key'];
  if (typeof apiKeyHeader === 'string' && apiKeyHeader) {
    const apiKey = await ApiKey.findOne({ key: hashKey(apiKeyHeader) });
    if (apiKey && !(apiKey.expiresAt && new Date() > apiKey.expiresAt)) {
      const user = await loadAndValidateUser(apiKey.user.toString());
      if (user) {
        ApiKey.updateOne({ _id: apiKey._id }, { lastUsedAt: new Date() }).exec();
        return user;
      }
    }
  }

  const bearerToken = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (bearerToken && process.env.TOKEN_SECRET) {
    try {
      const decoded = jwt.verify(bearerToken, process.env.TOKEN_SECRET) as decodedJWT & {
        sid?: string;
      };
      if (
        decoded.sid &&
        (await MobileSession.exists({
          _id: decoded.sid,
          user: decoded.id,
          expiresAt: { $gt: new Date() },
        }))
      ) {
        const user = await loadAndValidateUser(decoded.id.toString());
        if (user) {
          res.locals.mobileSessionId = decoded.sid;
          return user;
        }
      }
    } catch {
      // An old or broken token falls back to the local owner.
    }
  }

  return loadAndValidateUser(await getLocalOwnerId());
}

export function requireMobileSession(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  if (typeof res.locals.mobileSessionId !== 'string') {
    return next(apiError('auth.invalidToken', 401, 'Mobile session required'));
  }
  return next();
}

export async function protect(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await authenticateRequest(req, res);

    if (!user) {
      return next(apiError('auth.notAuthenticated', 401, 'Unauthorized'));
    }

    res.locals.user = user;
    return next();
  } catch (error) {
    if (error instanceof customError) {
      return next(error);
    }

    return next(apiError('auth.failed', 401, 'Authentication failed'));
  }
}

export function requireSessionAuth(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  if (req.headers['x-api-key']) {
    return next(
      apiError(
        'auth.forbidden',
        403,
        'API keys cannot access this endpoint'
      )
    );
  }

  return next();
}

export async function optionalProtect(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const user = await authenticateRequest(req, res);

    if (user) {
      res.locals.user = user;
    }

    return next();
  } catch (_error) {
    return next();
  }
}
