import { z } from 'zod';
import { nonEmpty, optionalObjectId } from '../../shared/schemas/common.schema';

export const customerBody = z.object({
    _id: optionalObjectId,
    name: nonEmpty,
    nit: nonEmpty
});

export const nameParams = z.object({ name: nonEmpty });

export type CustomerBody = z.infer<typeof customerBody>;
