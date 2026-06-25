import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { logger } from '../utils/logger';

// Define user roles
export type UserRole = 'user' | 'admin';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
}

// Attach user to Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

// JWT secret should be managed securely (e.g., env var, Vault, etc.)
const JWT_SECRET = process.env.JWT_SECRET || 'REPLACE_THIS_WITH_A_SECURE_SECRET';

/**
 * Authentication middleware.
 * Verifies JWT and attaches user info to req.user.
 */
export function authenticate(req: Request, res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const payload = jwt.verify(token, JWT_SECRET) as AuthenticatedUser;

    if (!payload || !payload.id || !payload.email || !payload.role) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }

    req.user = payload;
    next();
  } catch (error) {
    logger.warn('Authentication failed', { error });
    res.status(401).json({ error: 'Authentication failed.' });
  }
}

/**
 * Authorization middleware for role-based access control.
 * Usage: authorize('admin')
 */
export function authorize(requiredRole: UserRole) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.user.role !== requiredRole) {
      res.status(403).json({ error: 'Insufficient privileges.' });
      return;
    }
    next();
  };
}