import { HourBreakdown } from '../shared/models/hour-break-down.model';
import { WorkParams } from './build-work-params.util';

/** Cada valor en COP se redondea al millar más cercano. */
const ROUNDING_COP = 1000;

const roundToThousands = (value: number) => Math.round(value / ROUNDING_COP) * ROUNDING_COP;

/** Horas y valores por categoría que se guardan en un registro de Hour. */
export interface RatedHourFields {
    hrsOrd: number;
    valHrsOrd: number;
    hrsExtDia: number;
    valExtDia: number;
    hrsNoc: number;
    valHrsNoc: number;
    hrsExtNoc: number;
    valExtNoc: number;
    hrsDomDia: number;
    valDomDia: number;
    hrsExtDomDia: number;
    valExtDomDia: number;
    hrsDomNoc: number;
    valDomNoc: number;
    hrsExtDomNoc: number;
    valExtDomNoc: number;
    auxiliaryTrasport: number;
    total: number;
}

/**
 * Horas ordinarias que un registro ya valorado consumió del presupuesto del turno:
 * los cuatro cubos que el clasificador llena mientras queda presupuesto. Los cubos
 * `*Ext*` son recargos y no gastan nada.
 *
 * Lo usa `priceHourByDay` para repartir UN solo presupuesto entre los tramos de un
 * turno partido por día, de modo que partir no cambie en qué cubo cae cada hora.
 */
export const ordinaryHoursUsed = (rated: Pick<RatedHourFields, 'hrsOrd' | 'hrsNoc' | 'hrsDomDia' | 'hrsDomNoc'>): number => rated.hrsOrd + rated.hrsNoc + rated.hrsDomDia + rated.hrsDomNoc;

/**
 * Valora un desglose de horas: cada cubo es `horas × valorHora × multiplicador`,
 * redondeado al millar, y `total` es la suma sin redondear redondeada una vez.
 *
 * El auxilio de transporte NO se calcula aquí: pertenece al par (empleado, día) y
 * se resuelve al liquidar (transport-allowance.util.ts). Se fuerza a 0 para que
 * ningún valor enviado por el cliente llegue al documento.
 */
export const buildRates = <T extends { hourPrice: number }>(hour: T, breakdown: HourBreakdown, workParams: WorkParams): T & RatedHourFields => {
    const { hourPrice } = hour;
    const { rates } = workParams;

    const value = (hours: number, rate: number) => roundToThousands(hours * hourPrice * rate);

    return {
        ...hour,
        hrsOrd: breakdown.ordinaryDayHours,
        valHrsOrd: value(breakdown.ordinaryDayHours, rates.ordinary),
        hrsExtDia: breakdown.extraDayHours,
        valExtDia: value(breakdown.extraDayHours, rates.extraDay),
        hrsNoc: breakdown.ordinaryNightHours,
        valHrsNoc: value(breakdown.ordinaryNightHours, rates.ordinaryNight),
        hrsExtNoc: breakdown.extraNightHours,
        valExtNoc: value(breakdown.extraNightHours, rates.extraNight),
        hrsDomDia: breakdown.sundayDayHours,
        valDomDia: value(breakdown.sundayDayHours, rates.sundayDay),
        hrsExtDomDia: breakdown.extraSundayDayHours,
        valExtDomDia: value(breakdown.extraSundayDayHours, rates.extraSundayDay),
        hrsDomNoc: breakdown.sundayNightHours,
        valDomNoc: value(breakdown.sundayNightHours, rates.sundayNight),
        hrsExtDomNoc: breakdown.extraSundayNightHours,
        valExtDomNoc: value(breakdown.extraSundayNightHours, rates.extraSundayNight),
        auxiliaryTrasport: 0,
        total: roundToThousands(
            hourPrice *
                (breakdown.ordinaryDayHours * rates.ordinary +
                    breakdown.extraDayHours * rates.extraDay +
                    breakdown.ordinaryNightHours * rates.ordinaryNight +
                    breakdown.extraNightHours * rates.extraNight +
                    breakdown.sundayDayHours * rates.sundayDay +
                    breakdown.sundayNightHours * rates.sundayNight +
                    breakdown.extraSundayDayHours * rates.extraSundayDay +
                    breakdown.extraSundayNightHours * rates.extraSundayNight)
        )
    };
};
