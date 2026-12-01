import { createHash } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { User } from '@supabase/supabase-js';
import { supabase } from '../config/supabase';

export interface AuthenticatedRequest extends Request {
    user?: User;
}

// `supabase.auth.getUser` es un viaje de red por request. El cliente dispara
// varias llamadas seguidas con el mismo token (dashboard, pestañas del evento),
// así que un caché corto por instancia evita la mayoría de esos viajes.
const TOKEN_CACHE_TTL_MS = 60 * 1000;
const TOKEN_CACHE_MAX = 500;
const tokenCache = new Map<string, { user: User; expiresAt: number }>();

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const getCachedUser = (key: string): User | null => {
    const entry = tokenCache.get(key);
    if (!entry) return null;

    if (entry.expiresAt <= Date.now()) {
        tokenCache.delete(key);
        return null;
    }

    return entry.user;
};

const cacheUser = (key: string, user: User) => {
    if (tokenCache.size >= TOKEN_CACHE_MAX) {
        const oldest = tokenCache.keys().next().value;
        if (oldest) tokenCache.delete(oldest);
    }

    tokenCache.set(key, { user, expiresAt: Date.now() + TOKEN_CACHE_TTL_MS });
};

const unauthorized = (res: Response, message: string) => {
    res.status(401).json({ error: { message, details: null } });
};

export const verifyToken = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        unauthorized(res, 'Token no proporcionado o formato incorrecto');
        return;
    }

    const token = authHeader.slice('Bearer '.length).trim();

    if (!token) {
        unauthorized(res, 'Token no proporcionado o formato incorrecto');
        return;
    }

    const cacheKey = hashToken(token);
    const cached = getCachedUser(cacheKey);
    if (cached) {
        req.user = cached;
        next();
        return;
    }

    try {
        const { data, error } = await supabase.auth.getUser(token);

        if (error || !data.user) {
            // No se reenvía el objeto de error de Supabase: expone detalles internos.
            unauthorized(res, 'Token inválido o expirado');
            return;
        }

        cacheUser(cacheKey, data.user);
        req.user = data.user;
        next();
    } catch (err) {
        next(err);
    }
};
