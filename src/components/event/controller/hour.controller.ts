import { createHour, updateHour, getEventHourById, deleteHour, setHourApproval, getEmployeeEventsByCc, findOverlappingHour } from '../service/hour.service';
import { AuthenticatedRequest } from '../../../middleware/verifyToken';
import { IHour } from '../model/hour.model';
import { getSetting } from '../../setting/service/setting.service';
import { ISetting } from '../../setting/model/setting.model';
import { buildWorkParams } from '../../../util/build-work-params.util';
import { buildRates } from '../../../util/build-rates.util';
import { classifyWorkedHoursV2, collectDateStringsBogota } from '../../../util/classify-worked-hours-v2.util';
import { getHolidaysInRange } from '../../../util/get-holidays-in-range.util';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { conflict, notFound, unauthorized } from '../../../shared/http/http-error';
import { ClassifyHoursBody, EditHourBody, HourApprovalBody, HourBody } from '../event.schema';

const OVERLAP_MESSAGE = 'El rango de horas se solapa con un registro existente del mismo empleado en este evento';

type WorkParams = ReturnType<typeof buildWorkParams>;

/** 409 si el rango choca con otro registro del mismo empleado en el evento. Un turno abierto no se compara. */
const assertNoOverlap = async (hour: HourBody, excludeId?: string) => {
    if (!hour.endTime) return;

    const overlap = await findOverlappingHour({ eventId: hour.eventId, employeeId: hour.employeeId, startTime: hour.startTime, endTime: hour.endTime, excludeId });
    if (overlap) throw conflict(OVERLAP_MESSAGE, overlap);
};

/**
 * Clasifica y valora las horas de un registro. Sin endTime (turno abierto) se
 * devuelve tal cual. `total` es solo horas trabajadas: el auxilio de transporte se
 * resuelve por día al liquidar (transport-allowance.util.ts), no por registro.
 */
const computeHourTotals = async <T extends { startTime: Date; endTime?: Date | null }>(hour: T, workParams: WorkParams) => {
    if (!hour.endTime) return hour;

    const dateStrings = collectDateStringsBogota(hour.startTime, hour.endTime);
    const holidayDates = await getHolidaysInRange(dateStrings);

    const breakdown = classifyWorkedHoursV2({
        startTime: hour.startTime,
        endTime: hour.endTime,
        holidayDates,
        maxOrdinaryHoursPerShift: workParams.ordinaryShift.maxDailyHours,
        workingDays: workParams.ordinaryShift.workingDays,
        dayShift: workParams.timeRanges.dayShift
    });

    return buildRates({ ...hour, hasHour: false }, breakdown, workParams);
};

const loadWorkParams = async () => {
    const settings = await getSetting();
    return { settings: settings as ISetting, workParams: buildWorkParams(settings as ISetting) };
};

const addNewHour = asyncHandler(async (req, res) => {
    const body = req.body as HourBody;
    await assertNoOverlap(body);

    const { workParams } = await loadWorkParams();
    const { _id: _ignored, ...hour } = body;
    const priced = await computeHourTotals({ ...hour, date: hour.date ?? hour.startTime }, workParams);

    created(res, await createHour(priced as unknown as IHour));
});

const editHour = asyncHandler(async (req, res) => {
    const body = req.body as EditHourBody;
    await assertNoOverlap(body, body._id);

    const { workParams } = await loadWorkParams();
    const priced = await computeHourTotals({ ...body, date: body.date ?? body.startTime }, workParams);

    // Editar un registro invalida su aprobación.
    const updated = await updateHour({ ...priced, observations: null, approved: false, approvedBy: null, approvedAt: null } as unknown as IHour);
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

    const { settings, workParams } = await loadWorkParams();
    const computed = await computeHourTotals({ startTime, endTime, hourPrice, date: startTime }, workParams);

    // No employee here, so the one-per-day rule cannot be applied: report the
    // allowance this range would be worth on its own.
    const coveredDays = collectDateStringsBogota(startTime, endTime);
    const auxPerDay = settings.auxiliaryTrasport ?? 0;

    ok(res, {
        date: computed.date,
        startTime: computed.startTime,
        endTime: computed.endTime,
        hourPrice: computed.hourPrice,
        hrsOrd: computed.hrsOrd,
        valHrsOrd: computed.valHrsOrd,
        hrsExtDia: computed.hrsExtDia,
        valExtDia: computed.valExtDia,
        hrsNoc: computed.hrsNoc,
        valHrsNoc: computed.valHrsNoc,
        hrsExtNoc: computed.hrsExtNoc,
        valExtNoc: computed.valExtNoc,
        hrsDomDia: computed.hrsDomDia,
        valDomDia: computed.valDomDia,
        hrsExtDomDia: computed.hrsExtDomDia,
        valExtDomDia: computed.valExtDomDia,
        hrsDomNoc: computed.hrsDomNoc,
        valDomNoc: computed.valDomNoc,
        hrsExtDomNoc: computed.hrsExtDomNoc,
        valExtDomNoc: computed.valExtDomNoc,
        coveredDays,
        auxiliaryTrasport: coveredDays.length * auxPerDay,
        total: computed.total
    });
});

export { addNewHour, editHour, getHoursByEvent, deleteHourById, setApprovalHour, getEventsByEmployeeCc, debugClassifyHours };
