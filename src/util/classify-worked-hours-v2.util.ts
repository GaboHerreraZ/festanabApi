import { HourBreakdown } from '../shared/models/hour-break-down.model';
import { BOGOTA_TZ, DAY_MS, HOUR_MS, bogotaDayStart, bogotaDayString, bogotaParts } from './bogota-time.util';

export { BOGOTA_TZ, bogotaDayString };

const STEP_MS = 15 * 60 * 1000; // 15 minutes
// Horas que vale cada tick. Derivado de STEP_MS para que no puedan desalinearse.
const QUARTER = STEP_MS / HOUR_MS;

export interface ClassifyParams {
    startTime: Date;
    endTime: Date;
    holidayDates: Set<string>;
    maxOrdinaryHoursPerShift: number;
    workingDays: number[];
    dayShift: { start: number; end: number };
}

export const classifyWorkedHoursV2 = (params: ClassifyParams): HourBreakdown => {
    const { startTime, endTime, holidayDates, maxOrdinaryHoursPerShift, workingDays, dayShift } = params;

    const result: HourBreakdown = {
        ordinaryDayHours: 0,
        extraDayHours: 0,
        ordinaryNightHours: 0,
        extraNightHours: 0,
        sundayDayHours: 0,
        sundayNightHours: 0,
        extraSundayDayHours: 0,
        extraSundayNightHours: 0
    };

    if (!startTime || !endTime) return result;

    const startMs = startTime.getTime();
    const endMs = endTime.getTime();

    if (endMs <= startMs) return result;

    let remainingOrdinary = maxOrdinaryHoursPerShift;

    for (let cursor = startMs; cursor < endMs; cursor += STEP_MS) {
        const { dateStr, dayOfWeek, hour, minute } = bogotaParts(new Date(cursor));

        const decimalHour = hour + minute / 60;
        const isDayTime = decimalHour >= dayShift.start && decimalHour < dayShift.end;

        const isHoliday = holidayDates.has(dateStr);
        const isSundayOrHoliday = dayOfWeek === 0 || isHoliday || !workingDays.includes(dayOfWeek);

        const ordinarySlot = remainingOrdinary > 0;

        if (isSundayOrHoliday) {
            if (ordinarySlot && isDayTime) result.sundayDayHours += QUARTER;
            else if (ordinarySlot && !isDayTime) result.sundayNightHours += QUARTER;
            else if (!ordinarySlot && isDayTime) result.extraSundayDayHours += QUARTER;
            else result.extraSundayNightHours += QUARTER;
        } else {
            if (ordinarySlot && isDayTime) result.ordinaryDayHours += QUARTER;
            else if (ordinarySlot && !isDayTime) result.ordinaryNightHours += QUARTER;
            else if (!ordinarySlot && isDayTime) result.extraDayHours += QUARTER;
            else result.extraNightHours += QUARTER;
        }

        if (ordinarySlot) remainingOrdinary -= QUARTER;
    }

    return result;
};

export const collectDateStringsBogota = (startTime: Date, endTime: Date): string[] => {
    const startMs = startTime.getTime();
    const endMs = endTime.getTime();

    if (isNaN(startMs) || isNaN(endMs)) return [];

    // endMs is excluded, matching the classifier loop above: a shift that ends
    // exactly at Bogota midnight works no minute of the new day, so it must not
    // claim that day. Claiming it paid a second transport allowance.
    const lastWorkedMs = Math.max(startMs, endMs - 1);
    const lastDay = bogotaDayString(new Date(lastWorkedMs));

    const dates: string[] = [];
    const seen = new Set<string>();

    // Walk calendar days instead of STEP_MS ticks: stepping 15 minutes drops the
    // final day whenever the shift length is not a whole multiple of 15 minutes
    // (22:05 -> 00:02 used to stop at 23:50 and report a single day).
    // The upper bound on cursor is only a guard against a non-advancing step.
    for (let cursor = startMs; cursor <= lastWorkedMs + DAY_MS; cursor += DAY_MS) {
        const dateStr = bogotaDayString(new Date(cursor));

        if (!seen.has(dateStr)) {
            seen.add(dateStr);
            dates.push(dateStr);
        }

        if (dateStr >= lastDay) break;
    }

    return dates;
};

export interface TimeRange {
    startTime: Date;
    endTime: Date;
}

/**
 * Corta un rango en la medianoche de Bogotá: un tramo por día calendario que toca.
 *
 * Un turno que cruza la medianoche se guarda como un registro por día, no como uno
 * solo. Eso hace que el presupuesto de horas ordinarias se consuma **por día**
 * —como manda la jornada laboral— en vez de por turno, y que la tabla de horas se
 * lea por día.
 *
 * Los tramos se tocan en el instante exacto del corte, lo que no cuenta como
 * solapamiento: `findOverlappingHour` compara con `$gt`/`$lt` estrictos.
 */
export const splitByBogotaDay = (startTime: Date, endTime: Date): TimeRange[] => {
    const startMs = startTime.getTime();
    const endMs = endTime.getTime();

    if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) return [];

    const days = collectDateStringsBogota(startTime, endTime);
    if (days.length <= 1) return [{ startTime, endTime }];

    const segments: TimeRange[] = [];

    for (const day of days) {
        const dayStartMs = bogotaDayStart(day).getTime();
        const from = Math.max(startMs, dayStartMs);
        const to = Math.min(endMs, dayStartMs + DAY_MS);

        if (to > from) segments.push({ startTime: new Date(from), endTime: new Date(to) });
    }

    return segments;
};
