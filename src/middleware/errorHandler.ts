import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { HttpError } from '../shared/http/http-error';

type Mapped = { status: number; message: string; details: unknown };

/**
 * Traduce cualquier error a un status y un mensaje seguro para el cliente.
 * Los errores conocidos de Mongoose/Mongo dejan de salir como 500, y para los
 * 500 reales no se filtra el mensaje crudo del driver.
 */
const mapError = (err: unknown): Mapped => {
    if (err instanceof HttpError) {
        return { status: err.status, message: err.message, details: err.details };
    }

    if (err instanceof mongoose.Error.ValidationError) {
        const details = Object.fromEntries(Object.entries(err.errors).map(([path, e]) => [path, e.message]));
        return { status: 400, message: 'Datos inválidos', details };
    }

    if (err instanceof mongoose.Error.CastError) {
        return {
            status: 400,
            message: `El valor de '${err.path}' no es válido`,
            details: null
        };
    }

    if (isBsonError(err)) {
        return { status: 400, message: 'Identificador inválido', details: null };
    }

    if (isDuplicateKey(err)) {
        return {
            status: 409,
            message: 'Ya existe un registro con esos datos',
            details: err.keyValue ?? null
        };
    }

    if (isBodyParserError(err)) {
        return { status: err.status, message: err.message, details: null };
    }

    return { status: 500, message: 'Error interno del servidor', details: null };
};

const isBsonError = (err: unknown): err is Error => err instanceof Error && err.name === 'BSONError';

const isDuplicateKey = (err: unknown): err is Error & { code: number; keyValue?: Record<string, unknown> } => err instanceof Error && (err as { code?: number }).code === 11000;

/** Errores de express.json: cuerpo demasiado grande (413) o JSON malformado (400). */
const isBodyParserError = (err: unknown): err is Error & { status: number; type: string } => err instanceof Error && typeof (err as { status?: unknown }).status === 'number' && typeof (err as { type?: unknown }).type === 'string';

export const errorHandler = (
    err: unknown,
    req: Request,
    res: Response,
    // Express solo reconoce un error handler por su aridad 4.
    _next: NextFunction
) => {
    const mapped = mapError(err);

    if (mapped.status >= 500) {
        console.error(`[${req.method}] ${req.originalUrl} -> ${mapped.status}`, err);
    } else {
        console.warn(`[${req.method}] ${req.originalUrl} -> ${mapped.status} ${mapped.message}`);
    }

    if (res.headersSent) return;

    res.status(mapped.status).json({
        error: { message: mapped.message, details: mapped.details }
    });
};

/** Respuesta JSON para rutas inexistentes, en el mismo envelope que el resto de errores. */
export const notFoundHandler = (req: Request, res: Response) => {
    res.status(404).json({
        error: {
            message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
            details: null
        }
    });
};
