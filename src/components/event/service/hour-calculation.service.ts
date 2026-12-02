import { getSetting } from '../../setting/service/setting.service';
import { ISetting } from '../../setting/model/setting.model';
import { buildWorkParams, WorkParams } from '../../../util/build-work-params.util';
import { buildRates, ordinaryHoursUsed, RatedHourFields } from '../../../util/build-rates.util';
import { classifyWorkedHoursV2, collectDateStringsBogota, splitByBogotaDay } from '../../../util/classify-worked-hours-v2.util';
import { bogotaDayStart, bogotaDayString } from '../../../util/bogota-time.util';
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
export const priceHour = async <T extends HourRange & { hourPrice: number }>(hour: T, workParams: WorkParams, ordinaryBudget?: number): Promise<T | (T & RatedHourFields)> => {
    if (!hour.endTime) return hour;

    const holidayDates = await getHolidaysInRange(collectDateStringsBogota(hour.startTime, hour.endTime));

    const breakdown = classifyWorkedHoursV2({
        startTime: hour.startTime,
        endTime: hour.endTime,
        holidayDates,
        // Un turno partido por día reparte el presupuesto del turno entre sus
        // tramos, así que el tramo recibe lo que quedaba, no el máximo diario.
        maxOrdinaryHoursPerShift: ordinaryBudget ?? workParams.ordinaryShift.maxDailyHours,
        workingDays: workParams.ordinaryShift.workingDays,
        dayShift: workParams.timeRanges.dayShift
    });

    return buildRates(hour, breakdown, workParams);
};

/**
 * Un registro por día de Bogotá, ya clasificado y valorado.
 *
 * Un turno que cruza la medianoche entra como un solo rango y sale como varios
 * registros, cada uno con su propio `date`. Un turno abierto (sin `endTime`) no se
 * puede partir: se devuelve tal cual, y se partirá cuando lo cierren.
 *
 * **El reparto ordinaria/extra es el del turno completo, no el de cada día.** Los
 * tramos se valoran en orden pasándose el presupuesto de horas ordinarias que queda,
 * así que partir no cambia en qué cubo cae cada hora y el turno paga lo mismo que
 * pagaba como registro único. Darle a cada día su propio presupuesto abarataría los
 * turnos multi-día, y la política de la empresa es la contraria.
 */
export const priceHourByDay = async <T extends HourRange & { hourPrice: number; date?: Date | null }>(hour: T, workParams: WorkParams) => {
    const wholeRange = { ...hour, date: hour.date ?? hour.startTime };

    if (!hour.endTime) return [await priceHour(wholeRange, workParams)];

    const segments = splitByBogotaDay(hour.startTime, hour.endTime);
    if (segments.length <= 1) return [await priceHour(wholeRange, workParams)];

    const priced: (T & RatedHourFields)[] = [];
    let budget = workParams.ordinaryShift.maxDailyHours;

    // Secuencial a propósito: cada tramo necesita saber cuánto presupuesto dejó el
    // anterior, así que no se puede paralelizar.
    for (const segment of segments) {
        const record = (await priceHour({ ...hour, ...segment, date: bogotaDayStart(bogotaDayString(segment.startTime)) }, workParams, budget)) as T & RatedHourFields;

        budget = Math.max(0, budget - ordinaryHoursUsed(record));
        priced.push(record);
    }

    // `buildRates` redondea el total de cada registro al millar, así que la suma de
    // los tramos puede quedar hasta 500 por tramo por encima o por debajo de lo que
    // pagaba el turno como registro único (18 h -> 232.500 -> 233.000 y 7 h ->
    // 117.500 -> 118.000 suman 1.000 de más). El turno debe pagar lo mismo esté
    // partido o no, así que el último tramo absorbe la diferencia.
    const whole = (await priceHour(wholeRange, workParams)) as T & RatedHourFields;
    const drift = whole.total - priced.reduce((sum, record) => sum + record.total, 0);

    if (drift !== 0) priced[priced.length - 1].total += drift;

    return priced;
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
