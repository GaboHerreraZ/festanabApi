import { z } from 'zod';
import { dateInput, eventStatus, money, nonEmpty, objectId, optionalObjectId } from '../../shared/schemas/common.schema';

// ---------- Event ----------

export const eventBody = z
    .object({
        _id: optionalObjectId,
        description: nonEmpty,
        owner: nonEmpty,
        nit: nonEmpty,
        location: nonEmpty,
        date: dateInput.optional(),
        time: dateInput.nullable().optional(),
        // Solo se usa al crear; el estado cambia por update-status.
        customerId: optionalObjectId
    })
    .refine((event) => event._id || event.customerId, { message: 'customerId es requerido al crear un evento', path: ['customerId'] });

export const eventStatusBody = z.object({
    _id: objectId,
    status: eventStatus
});

export const eventsQuery = z.object({
    status: eventStatus.optional(),
    search: z.string().trim().optional()
});

// ---------- Event detail (secciones e ítems de la cotización) ----------

export const sectionParams = z.object({ eventId: objectId, sectionId: objectId });

export const itemParams = sectionParams.extend({ itemId: objectId });

export const sectionBody = z.object({ name: nonEmpty });

export const sectionDescriptionBody = z.object({
    eventId: objectId,
    sectionId: objectId,
    description: z.string()
});

export const itemBody = z.object({
    _id: optionalObjectId,
    name: nonEmpty,
    description: z.string().optional(),
    quantity: money.optional(),
    rentalPrice: money,
    costPrice: money,
    owner: z.enum(['Propio', 'Tercero']).optional(),
    done: z.boolean().optional(),
    disabled: z.boolean().optional()
});

export const aiuSectionBody = z.object({
    // Opcional mientras el cliente no lo envíe; acota la sección al evento.
    eventId: optionalObjectId,
    sectionId: objectId,
    items: z.array(itemBody)
});

// ---------- Bills ----------

export const billBody = z.object({
    _id: optionalObjectId,
    eventId: objectId,
    name: nonEmpty,
    date: dateInput.optional(),
    value: money,
    paymentType: z.enum(['Efectivo', 'Transferencia']),
    paymentCompany: z.enum(['Bancolombia', 'Nequi', 'Banco de Bogotá']).nullable().optional(),
    observations: z.string().optional(),
    conciliation: z.boolean().optional(),
    billType: z.string().optional()
});

// ---------- Hours ----------

const hourFields = z.object({
    _id: optionalObjectId,
    eventId: objectId,
    employeeId: objectId,
    employee: nonEmpty,
    cc: z.coerce.string().trim().min(1, 'Requerido'),
    date: dateInput.optional(),
    startTime: dateInput,
    // Sin endTime es un turno abierto: se guarda sin liquidar horas.
    endTime: dateInput.nullable().optional(),
    hourPrice: money,
    observations: z.string().nullable().optional()
});

const endAfterStart = { message: 'endTime debe ser mayor que startTime', path: ['endTime'] };

export const hourBody = hourFields.refine((hour) => !hour.endTime || hour.endTime.getTime() > hour.startTime.getTime(), endAfterStart);

export const editHourBody = hourFields.extend({ _id: objectId }).refine((hour) => !hour.endTime || hour.endTime.getTime() > hour.startTime.getTime(), endAfterStart);

export const hourApprovalBody = z.object({
    approved: z.boolean({ invalid_type_error: "'approved' debe ser booleano" }),
    observations: z.string().nullable().optional()
});

export const classifyHoursBody = z
    .object({
        startTime: dateInput,
        endTime: dateInput,
        hourPrice: money
    })
    .refine((range) => range.endTime.getTime() > range.startTime.getTime(), endAfterStart);

export const ccParams = z.object({ cc: z.string().regex(/^\d+$/, 'Cédula inválida') });

// ---------- Employee services ----------

const employeeServiceFields = z.object({
    _id: optionalObjectId,
    eventId: objectId,
    employeeId: objectId,
    employee: nonEmpty,
    cc: z.coerce.string().trim().min(1, 'Requerido'),
    date: dateInput.optional(),
    total: money,
    servicePrice: money,
    quantity: z.coerce.number().int().min(1, 'Mínimo 1'),
    service: nonEmpty,
    serviceId: objectId,
    // Sin descripción el cliente manda null.
    observations: z.string().nullable().optional()
});

export const employeeServiceBody = employeeServiceFields;

export const editEmployeeServiceBody = employeeServiceFields.extend({ _id: objectId });

// ---------- Event employees (staff) ----------

export const eventEmployeeBody = z.object({
    eventId: objectId,
    employeeId: objectId
});

// ---------- Customer quotes ----------

export const customerQuoteBody = z.object({ eventId: objectId });

// ---------- Billing / payment receipts ----------

export const billingParams = z.object({ eventId: objectId, employeeId: objectId });

export const paymentReceiptBody = z.object({
    fileName: nonEmpty,
    mimeType: nonEmpty,
    data: z.string().min(1, 'Requerido')
});

// ---------- Dashboard ----------

export const dashboardQuery = z.object({
    year: z.coerce.number({ invalid_type_error: 'El año debe ser un número' }).int().min(2000, 'Año fuera de rango').max(2100, 'Año fuera de rango').optional(),
    // En la URL el mes va de 1 (enero) a 12 (diciembre), que es lo que manda el
    // cliente y lo que se espera al probar a mano. Se traduce aquí al índice base
    // cero que usan `getMonthRange` y MONTH_LABELS en el servicio.
    month: z.coerce
        .number({ invalid_type_error: 'El mes debe ser un número' })
        .int()
        .min(1, 'El mes va de 1 a 12')
        .max(12, 'El mes va de 1 a 12')
        .transform((month) => month - 1)
        .optional()
});

// Las tres gráficas son series anuales de 12 meses: `month` no las toca. Declararlo
// así hace que zod descarte el `month` que el cliente manda igual, en vez de
// validarlo para luego tirarlo en el controlador. `cards` sí es de un solo mes.
export const dashboardYearQuery = dashboardQuery.pick({ year: true });

export type EventBody = z.infer<typeof eventBody>;
export type EventStatusBody = z.infer<typeof eventStatusBody>;
export type EventsQuery = z.infer<typeof eventsQuery>;
export type SectionParams = z.infer<typeof sectionParams>;
export type ItemParams = z.infer<typeof itemParams>;
export type SectionBody = z.infer<typeof sectionBody>;
export type SectionDescriptionBody = z.infer<typeof sectionDescriptionBody>;
export type ItemBody = z.infer<typeof itemBody>;
export type AiuSectionBody = z.infer<typeof aiuSectionBody>;
export type BillBody = z.infer<typeof billBody>;
export type HourBody = z.infer<typeof hourBody>;
export type EditHourBody = z.infer<typeof editHourBody>;
export type HourApprovalBody = z.infer<typeof hourApprovalBody>;
export type ClassifyHoursBody = z.infer<typeof classifyHoursBody>;
export type EmployeeServiceBody = z.infer<typeof employeeServiceBody>;
export type EditEmployeeServiceBody = z.infer<typeof editEmployeeServiceBody>;
export type EventEmployeeBody = z.infer<typeof eventEmployeeBody>;
export type CustomerQuoteBody = z.infer<typeof customerQuoteBody>;
export type BillingParams = z.infer<typeof billingParams>;
export type PaymentReceiptBody = z.infer<typeof paymentReceiptBody>;
export type DashboardQuery = z.infer<typeof dashboardQuery>;
export type DashboardYearQuery = z.infer<typeof dashboardYearQuery>;
