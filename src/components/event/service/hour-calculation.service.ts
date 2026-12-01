import { getSetting } from '../../setting/service/setting.service';
import { ISetting } from '../../setting/model/setting.model';
import { buildWorkParams, WorkParams } from '../../../util/build-work-params.util';
import { buildRates, RatedHourFields } from '../../../util/build-rates.util';
import { classifyWorkedHoursV2, collectDateStringsBogota } from '../../../util/classify-worked-hours-v2.util';
import { getHolidaysInRange } from '../../../util/get-holidays-in-range.util';
import { conflict } from '../../../shared/http/http-error';
import { findOverlappingHour } from './hour.service';

/**
 * Reglas de negocio de un registro de horas: solapamiento, clasificación y
 * valoración. Nada aquí sabe de HTTP salvo el 409 de solapamiento.
 */

const OVERLAP_MESSAGE = 'El rango de horas se solapa con un registro existente del mismo empleado en este evento';

export interface HourRange {
    startTime: Date;
    endTime?: Date | null;
}

/** 409 si el rango choca con otro registro del mismo empleado en el evento. Un turno abierto no se compara. */
export const assertNoOverlap = async (hour: HourRange & { eventId: string; employeeId: string }, excludeId?: string) => {
    if (!hour.endTime) return;

    const overlap = await findOverlappingHour({ eventId: hour.eventId, employeeId: hour.employeeId, startTime: hour.startTime, endTime: hour.endTime, excludeId });
    if (overlap) throw conflict(OVERLAP_MESSAGE, overlap);
};

export const loadWorkParams = async () => {
    const settings = (await getSetting()) as ISetting;
    return { settings, workParams: buildWorkParams(settings) };
};

/**
 * Clasifica y valora las horas de un registro. Sin endTime (turno abierto) se
 * devuelve tal cual, sin cubos. `total` es solo horas trabajadas: el auxilio de
 * transporte se resuelve por día al liquidar (transport-allowance.util.ts).
 */
export const priceHour = async <T extends HourRange & { hourPrice: number }>(hour: T, workParams: WorkParams): Promise<T | (T & RatedHourFields)> => {
    if (!hour.endTime) return hour;

    const holidayDates = await getHolidaysInRange(collectDateStringsBogota(hour.startTime, hour.endTime));

    const breakdown = classifyWorkedHoursV2({
        startTime: hour.startTime,
        endTime: hour.endTime,
        holidayDates,
        maxOrdinaryHoursPerShift: workParams.ordinaryShift.maxDailyHours,
        workingDays: workParams.ordinaryShift.workingDays,
        dayShift: workParams.timeRanges.dayShift
    });

    return buildRates(hour, breakdown, workParams);
};

/** Editar un registro invalida su aprobación. */
export const clearApproval = <T>(hour: T) => ({ ...hour, observations: null, approved: false, approvedBy: null, approvedAt: null });

/**
 * Clasificación de un rango sin empleado ni evento, para la calculadora de
 * depuración. Sin empleado no aplica la regla de un auxilio por día, así que se
 * reporta lo que valdría ese rango por sí solo.
 */
export const classifyRange = async (startTime: Date, endTime: Date, hourPrice: number) => {
    const { settings, workParams } = await loadWorkParams();
    const computed = await priceHour({ date: startTime, startTime, endTime, hourPrice }, workParams);

    const coveredDays = collectDateStringsBogota(startTime, endTime);
    const auxPerDay = settings.auxiliaryTrasport ?? 0;

    return { ...computed, coveredDays, auxiliaryTrasport: coveredDays.length * auxPerDay };
};
