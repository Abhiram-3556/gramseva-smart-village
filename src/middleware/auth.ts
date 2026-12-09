import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/security.ts';
import { getUserById, upsertFirebaseUser } from '../db/queries.ts';

export interface AuthUser {
  id: number;
  uid: string;
  email: string | null;
  name: string;
  mobile: string | null;
  village: string;
  role: 'villager' | 'driver' | 'admin';
}

export interface AuthRequest extends Request {
  authUser?: AuthUser;
}

const OWNER_ADMIN_EMAILS = new Set([
  'khanagoudprajwal00@gmail.com',
]);

async function resolveBearerUser(authHeader: string | undefined): Promise<AuthUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  // 1. Check GramSeva server-signed Bearer token
  if (token.startsWith('gs.')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    const dbUser = await getUserById(payload.userId);
    if (!dbUser) return null;
    return {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      name: dbUser.name,
      mobile: dbUser.mobile,
      village: dbUser.village,
      role: dbUser.role as AuthUser['role'],
    };
  }

  // 2. Otherwise verify Firebase Auth ID token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email ?? null;
    const role: AuthUser['role'] =
      email && OWNER_ADMIN_EMAILS.has(email.toLowerCase()) ? 'admin' : 'villager';
    const dbUser = await upsertFirebaseUser({
      uid: decoded.uid,
      email,
      name: decoded.name || (email ? email.split('@')[0] : 'Citizen'),
      role,
    });
    return {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      name: dbUser.name,
      mobile: dbUser.mobile,
      village: dbUser.village,
      role: dbUser.role as AuthUser['role'],
    };
  } catch {
    return null;
  }
}

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  try {
    const user = await resolveBearerUser(req.headers.authorization);
    if (user) req.authUser = user;
  } catch (err) {
    console.error('Optional auth check failed:', err);
  }
  next();
};

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await resolveBearerUser(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    req.authUser = user;
    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  await requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      return res.status(403).json({ error: 'Panchayat Administrator access required.' });
    }
    next();
  });
};

export const requireDriverOrAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  await requireAuth(req, res, () => {
    if (req.authUser?.role !== 'driver' && req.authUser?.role !== 'admin') {
      return res.status(403).json({ error: 'Vehicle driver or administrator access required.' });
    }
    next();
  });
};
