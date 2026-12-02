import { createHour, updateHour, getEventHourById, deleteHour, setHourApproval, getEmployeeEventsByCc } from '../service/hour.service';
import { assertNoOverlap, classifyRange, clearApproval, loadWorkParams, priceHourByDay } from '../service/hour-calculation.service';
import { AuthenticatedRequest } from '../../../middleware/verifyToken';
import { IHour } from '../model/hour.model';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound, unauthorized } from '../../../shared/http/http-error';
import { ClassifyHoursBody, EditHourBody, HourApprovalBody, HourBody } from '../event.schema';

/**
 * Un turno que cruza la medianoche de Bogotá se guarda como un registro por día,
 * así que la respuesta es siempre un arreglo, incluso cuando hay un solo registro.
 */
const addNewHour = asyncHandler(async (req, res) => {
    const body = req.body as HourBody;
    await assertNoOverlap(body);

    const { workParams } = await loadWorkParams();
    const { _id: _ignored, ...hour } = body;
    const priced = await priceHourByDay(hour, workParams);

    created(
        res,
        await Promise.all(priced.map((record) => createHour(record as unknown as IHour)))
    );
});

/**
 * Editar un rango que cruza la medianoche lo convierte en varios registros, así que
 * el original se borra y se crean los tramos. El `_id` cambia en ese caso; editar ya
 * invalidaba la aprobación de todos modos.
 */
const editHour = asyncHandler(async (req, res) => {
    const body = req.body as EditHourBody;
    await assertNoOverlap(body, body._id);

    const { workParams } = await loadWorkParams();
    const priced = await priceHourByDay(body, workParams);

    if (priced.length === 1) {
        const updated = await updateHour(clearApproval(priced[0]) as unknown as IHour);
        if (!updated) throw notFound('Registro de horas no encontrado');

        ok(res, [updated]);
        return;
    }

    const existing = await deleteHour(body._id);
    if (!existing) throw notFound('Registro de horas no encontrado');

    const records = await Promise.all(
        priced.map((record) => {
            const { _id: _dropped, ...rest } = record as typeof record & { _id?: unknown };
            return createHour(clearApproval(rest) as unknown as IHour);
        })
    );

    ok(res, records);
});

const getHoursByEvent = asyncHandler(async (req, res) => {
    ok(res, await getEventHourById(req.params.eventId));
});

const getEventsByEmployeeCc = asyncHandler(async (req, res) => {
    ok(res, await getEmployeeEventsByCc(req.params.cc));
});

const deleteHourById = asyncHandler(async (req, res) => {
    const deleted = await deleteHour(req.params.id);
    if (!deleted) throw notFound('Registro de horas no encontrado');

    noContent(res);
});

const setApprovalHour = asyncHandler<AuthenticatedRequest>(async (req, res) => {
    const { approved, observations } = req.body as HourApprovalBody;
    if (!req.user) throw unauthorized('Se requiere un usuario autenticado');

    const hour = await setHourApproval(req.params.id, approved, req.user.id, observations ?? null);
    if (!hour) throw notFound('Registro de horas no encontrado');

    ok(res, hour);
});

const debugClassifyHours = asyncHandler(async (req, res) => {
    const { startTime, endTime, hourPrice } = req.body as ClassifyHoursBody;

    ok(res, await classifyRange(startTime, endTime, hourPrice));
});

export { addNewHour, editHour, getHoursByEvent, deleteHourById, setApprovalHour, getEventsByEmployeeCc, debugClassifyHours };
