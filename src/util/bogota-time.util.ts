/**
 * Único punto donde se resuelve "qué día y hora es este instante en Bogotá".
 * Colombia no tiene horario de verano, así que el offset es una constante.
 */
export const BOGOTA_TZ = 'America/Bogota';
export const BOGOTA_UTC_OFFSET = '-05:00';

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

// Construir un Intl.DateTimeFormat es lo caro (carga de locale y zona horaria);
// usarlo es barato. Uno solo para todo el proceso.
const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: BOGOTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false
});

const WEEKDAY: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6
};

export interface BogotaParts {
    /** `YYYY-MM-DD` en Bogotá. */
    dateStr: string;
    /** 0 = domingo … 6 = sábado. */
    dayOfWeek: number;
    hour: number;
    minute: number;
}

export const bogotaParts = (date: Date): BogotaParts => {
    const parts = formatter.formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';

    return {
        dateStr: `${get('year')}-${get('month')}-${get('day')}`,
        dayOfWeek: WEEKDAY[get('weekday')] ?? 0,
        hour: Number(get('hour')),
        minute: Number(get('minute'))
    };
};

/** `YYYY-MM-DD` de Bogotá para un instante. */
export const bogotaDayString = (date: Date): string => bogotaParts(date).dateStr;

/** Instante UTC en que empieza un día `YYYY-MM-DD` de Bogotá. */
export const bogotaDayStart = (day: string): Date => new Date(`${day}T00:00:00.000${BOGOTA_UTC_OFFSET}`);
