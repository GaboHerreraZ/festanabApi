/**
 * Error con código HTTP. Lanzarlo desde un controlador o servicio hace que
 * errorHandler responda con ese status y el envelope `{ error: { message, details } }`.
 */
export class HttpError extends Error {
    readonly status: number;
    readonly details: unknown;

    constructor(status: number, message: string, details?: unknown) {
        super(message);
        this.name = 'HttpError';
        this.status = status;
        this.details = details ?? null;
    }
}

export const badRequest = (message: string, details?: unknown) => new HttpError(400, message, details);

export const unauthorized = (message: string) => new HttpError(401, message);

export const notFound = (message = 'Recurso no encontrado') => new HttpError(404, message);

export const conflict = (message: string, details?: unknown) => new HttpError(409, message, details);
