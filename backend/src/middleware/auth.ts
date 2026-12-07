import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { prisma } from '../common/prisma.js';
import { AppError } from '../common/errors.js';
import { Role } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  companyId: string;
  companyCode: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Verifies a login token against the current JWT_SECRET, then any JWT_PREVIOUS_SECRETS,
 * so the secret can be rotated without logging users out. Algorithm is pinned to HS256.
 */
export function verifyToken(token: string): any {
  const secrets = [config.jwtSecret, ...config.jwtPreviousSecrets];
  let lastError: unknown;
  for (const secret of secrets) {
    try {
      return jwt.verify(token, secret, { algorithms: ['HS256'] });
    } catch (err: any) {
      lastError = err;
      // An expired or malformed token won't become valid under another secret
      if (err?.name !== 'JsonWebTokenError' || err?.message !== 'invalid signature') break;
    }
  }
  throw lastError;
}

export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required. Missing Bearer token.', 401);
    }

    const token = authHeader.split(' ')[1];
    let decoded: any;
    try {
      decoded = verifyToken(token);
    } catch (err) {
      throw new AppError('Invalid or expired token', 401);
    }

    // Runs on every authenticated request: fetch only the columns needed to
    // build req.user (avoids loading passwordHash and the full Company row).
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        name: true,
        isActive: true,
        memberships: {
          select: {
            companyId: true,
            role: true,
            isDefault: true,
            company: { select: { code: true, isActive: true } },
          },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new AppError('User account not found or deactivated', 401);
    }

    if (user.memberships.length === 0) {
      throw new AppError('User has no company memberships assigned', 403);
    }

    // Determine target company: Check X-Company-Id header or user's default company
    const requestedCompanyId = req.headers['x-company-id'] as string;
    let activeMembership = user.memberships.find((m) => m.companyId === requestedCompanyId);

    if (!activeMembership) {
      // Fallback to default or first available membership
      activeMembership = user.memberships.find((m) => m.isDefault) || user.memberships[0];
    }

    if (!activeMembership || !activeMembership.company.isActive) {
      throw new AppError('Unauthorized access to the requested company', 403);
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: activeMembership.role,
      companyId: activeMembership.companyId,
      companyCode: activeMembership.company.code,
    };

    next();
  } catch (error) {
    next(error);
  }
};

