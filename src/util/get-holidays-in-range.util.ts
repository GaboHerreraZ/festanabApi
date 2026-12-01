import { CO_HOLIDAYS } from '../data/co-holidays.data';

const FETCH_TIMEOUT_MS = 3000;
const holidayCache = new Map<number, Set<string>>();

const fetchHolidaysFromNager = async (year: number): Promise<Set<string>> => {
    const response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/CO`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });

    if (!response.ok) {
        throw new Error(`Nager.Date respondió ${response.status} para ${year}`);
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
        throw new Error(`Nager.Date devolvió un cuerpo inesperado para ${year}`);
    }

    const dates = payload.map((holiday) => (typeof holiday === 'object' && holiday && 'date' in holiday ? (holiday as { date: unknown }).date : null)).filter((date): date is string => typeof date === 'string');

    return new Set(dates);
};

/**
 * Festivos de un año. La lista local manda cuando existe (crear una hora no debe
 * depender de un tercero); Nager.Date solo cubre los años que falten en ella.
 */
const holidaysForYear = async (year: number): Promise<Set<string>> => {
    const cached = holidayCache.get(year);
    if (cached) return cached;

    const local = CO_HOLIDAYS[year];
    const set = local ? new Set(local) : await fetchHolidaysFromNager(year);

    holidayCache.set(year, set);
    return set;
};

/** Subconjunto de `dateStrings` (`YYYY-MM-DD`) que son festivos en Colombia. */
export const getHolidaysInRange = async (dateStrings: string[]): Promise<Set<string>> => {
    const byYear = new Map<number, string[]>();
    for (const ds of dateStrings) {
        const year = Number(ds.slice(0, 4));
        const list = byYear.get(year) ?? [];
        list.push(ds);
        byYear.set(year, list);
    }

    const result = new Set<string>();
    for (const [year, dates] of byYear) {
        const holidays = await holidaysForYear(year);
        for (const ds of dates) {
            if (holidays.has(ds)) result.add(ds);
        }
    }

    return result;
};
