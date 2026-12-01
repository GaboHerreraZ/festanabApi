import { z } from 'zod';
import { money, nonEmpty, optionalObjectId } from '../../shared/schemas/common.schema';

export const employeeBody = z.object({
    _id: optionalObjectId,
    name: nonEmpty,
    // El cliente envía la cédula como texto; el modelo la guarda como Number.
    cc: z.coerce.number({ invalid_type_error: 'La cédula debe ser numérica' }).int().nonnegative(),
    hourPrice: money
});

export type EmployeeBody = z.infer<typeof employeeBody>;
