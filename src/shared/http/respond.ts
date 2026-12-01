import { Response } from 'express';

/**
 * Único punto donde se decide el envelope `{ data }` y el código de estado.
 * GET y update → ok (200); create → created (201); delete → noContent (204, sin cuerpo).
 */
export const ok = (res: Response, data: unknown) => {
    res.status(200).json({ data });
};

export const created = (res: Response, data: unknown) => {
    res.status(201).json({ data });
};

export const noContent = (res: Response) => {
    res.status(204).send();
};
