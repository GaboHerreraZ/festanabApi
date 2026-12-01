import { z } from 'zod';
import { money, nonEmpty, optionalObjectId } from '../../shared/schemas/common.schema';

export const moduleBody = z.object({
    _id: optionalObjectId,
    module: nonEmpty
});

export const serviceBody = z.object({
    _id: optionalObjectId,
    service: nonEmpty,
    price: money,
    description: z.string().optional()
});

export type ModuleBody = z.infer<typeof moduleBody>;
export type ServiceBody = z.infer<typeof serviceBody>;
