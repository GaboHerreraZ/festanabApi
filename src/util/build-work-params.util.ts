import { ISetting } from '../components/setting/model/setting.model';

export interface WorkParams {
    ordinaryShift: {
        /** Horas ordinarias por turno; a partir de ahí todo es extra. */
        maxDailyHours: number;
        /** Días que cuentan como laborables (0 = domingo). */
        workingDays: number[];
    };
    timeRanges: {
        /** Franja diurna en horas de Bogotá [start, end). Fuera de ella es nocturno. */
        dayShift: { start: number; end: number };
    };
    /** Multiplicadores sobre el valor de la hora, derivados de los porcentajes de Setting. */
    rates: {
        ordinary: number;
        extraDay: number;
        ordinaryNight: number;
        extraNight: number;
        sundayDay: number;
        sundayNight: number;
        extraSundayDay: number;
        extraSundayNight: number;
    };
}

/**
 * Convierte los recargos porcentuales de Setting en multiplicadores. La forma del
 * turno (7 h ordinarias, franja diurna 06:00–19:00) está fija aquí; los domingos y
 * festivos se detectan por calendario, por eso `workingDays` incluye los siete días.
 */
export const buildWorkParams = (settings: ISetting): WorkParams => ({
    ordinaryShift: {
        maxDailyHours: 7,
        workingDays: [0, 1, 2, 3, 4, 5, 6]
    },
    timeRanges: {
        dayShift: { start: 6, end: 19 }
    },
    rates: {
        ordinary: 1,
        extraDay: 1 + settings.daytimeOvertimeHour / 100, // Recargo Hora Extra Diurna
        ordinaryNight: 1 + settings.regularNighttimeHour / 100, // Hora Nocturna Ordinaria
        extraNight: 1 + settings.nighttimeOvertimeHour / 100, // Hora Extra Nocturna
        sundayDay: 1 + settings.sundayAndHolidayHour / 100, // Hora Dominicales y Festivos
        sundayNight: 1 + settings.nightWorkSundayHoliday / 100, // Trabajo Nocturno Dominical o Festivo
        extraSundayDay: 1 + settings.daytimeOvertimeSundayHoliday / 100, // Hora Extra Diurna Dominicales y Festivos
        extraSundayNight: 1 + settings.nighttimeOvertimeSundayHoliday / 100 // Hora Extra Nocturna Dominicales y Festivos
    }
});
