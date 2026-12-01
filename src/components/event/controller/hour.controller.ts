import { createHour, updateHour, getEventHourById, deleteHour, setHourApproval, getEmployeeEventsByCc } from '../service/hour.service';
import { assertNoOverlap, classifyRange, clearApproval, loadWorkParams, priceHour } from '../service/hour-calculation.service';
import { AuthenticatedRequest } from '../../../middleware/verifyToken';
import { IHour } from '../model/hour.model';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound, unauthorized } from '../../../shared/http/http-error';
import { ClassifyHoursBody, EditHourBody, HourApprovalBody, HourBody } from '../event.schema';

const addNewHour = asyncHandler(async (req, res) => {
    const body = req.body as HourBody;
    await assertNoOverlap(body);

    const { workParams } = await loadWorkParams();
    const { _id: _ignored, ...hour } = body;
    const priced = await priceHour({ ...hour, date: hour.date ?? hour.startTime }, workParams);

    created(res, await createHour(priced as unknown as IHour));
});

const editHour = asyncHandler(async (req, res) => {
    const body = req.body as EditHourBody;
    await assertNoOverlap(body, body._id);

    const { workParams } = await loadWorkParams();
    const priced = await priceHour({ ...body, date: body.date ?? body.startTime }, workParams);

    const updated = await updateHour(clearApproval(priced) as unknown as IHour);
    if (!updated) throw notFound('Registro de horas no encontrado');

    ok(res, updated);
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
