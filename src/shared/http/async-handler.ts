import { NextFunction, Request, RequestHandler, Response } from 'express';

type AsyncRequestHandler<R extends Request = Request> = (req: R, res: Response, next: NextFunction) => Promise<unknown>;

/**
 * Envuelve un handler async para que cualquier excepción (o promesa rechazada)
 * llegue a errorHandler vía next(). Sustituye el try/catch/next(error) repetido en
 * cada controlador: lanzar un HttpError es la forma de responder 400/404/409.
 */
export const asyncHandler =
    <R extends Request = Request>(fn: AsyncRequestHandler<R>): RequestHandler =>
    (req, res, next) => {
        fn(req as R, res, next).catch(next);
    };
