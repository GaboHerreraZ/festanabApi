import { z } from 'zod';
import { money, nonEmpty, optionalObjectId } from '../../shared/schemas/common.schema';

export const productBody = z.object({
    _id: optionalObjectId,
    name: nonEmpty,
    quantity: money,
    rentalPrice: money,
    description: z.string().optional().default('')
});

export const nameParams = z.object({ name: nonEmpty });

export type ProductBody = z.infer<typeof productBody>;
