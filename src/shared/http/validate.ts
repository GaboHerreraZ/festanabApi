import { RequestHandler } from 'express';
import { ZodError, ZodTypeAny } from 'zod';
import { badRequest } from './http-error';

type RequestPart = 'params' | 'query' | 'body';

export type RequestSchemas = Partial<Record<RequestPart, ZodTypeAny>>;

const PARTS: RequestPart[] = ['params', 'query', 'body'];

const describeIssues = (error: ZodError) => error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));

/**
 * Valida params/query/body con zod y deja en `req` el valor parseado: campos
 * desconocidos fuera (sin mass assignment), números y fechas ya convertidos.
 * Falla con 400 `{ error: { message, details: [{ path, message }] } }`.
 */
export const validate =
    (schemas: RequestSchemas): RequestHandler =>
    (req, _res, next) => {
        for (const part of PARTS) {
            const schema = schemas[part];
            if (!schema) continue;

            const result = schema.safeParse(req[part]);

            if (!result.success) {
                const issues = describeIssues(result.error);
                const first = issues[0];
                const message = first?.path ? `Datos inválidos en '${first.path}': ${first.message}` : `Datos inválidos: ${first?.message ?? ''}`;
                next(badRequest(message, issues));
                return;
            }

            req[part] = result.data;
        }

        next();
    };
