import { z } from 'zod';

/** Piezas de validación compartidas por todos los dominios. */

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Identificador inválido');

/** `_id` de los add-edit-*: ausente, vacío o null significa "crear". */
export const optionalObjectId = z.preprocess((value) => (value === '' || value === null ? undefined : value), objectId.optional());

export const idParams = z.object({ id: objectId });

export const eventIdParams = z.object({ eventId: objectId });

export const nonEmpty = z.string().trim().min(1, 'Requerido');

export const money = z.coerce.number({ invalid_type_error: 'Debe ser un número' }).min(0, 'No puede ser negativo');

export const dateInput = z.coerce.date({ invalid_type_error: 'Fecha inválida', required_error: 'Fecha requerida' });

export const EVENT_STATUSES = ['inQuote', 'approved', 'pending', 'completed'] as const;

export const eventStatus = z.enum(EVENT_STATUSES, { errorMap: () => ({ message: `Debe ser uno de: ${EVENT_STATUSES.join(', ')}` }) });

export type EventStatus = z.infer<typeof eventStatus>;
