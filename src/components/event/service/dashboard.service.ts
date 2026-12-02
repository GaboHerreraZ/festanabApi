import { PipelineStage } from 'mongoose';
import { Event } from '../model/event.model';
import { Hour } from '../model/hour.model';
import { COLL } from '../../../shared/collections';
import { BOGOTA_TZ, bogotaDayStart } from '../../../util/bogota-time.util';

const MONTH_LABELS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const STATUS_LABELS: Record<string, string> = {
    inQuote: 'En cotización',
    approved: 'Aprobados',
    pending: 'Pendientes',
    completed: 'Finalizados'
};

const STATUS_COLORS: Record<string, string> = {
    inQuote: '#FFB74D',
    approved: '#64B5F6',
    pending: '#BA68C8',
    completed: '#81C784'
};

const STATUS_KEYS = Object.keys(STATUS_LABELS);

/** Los ocho cubos de horas de un registro; su suma son las horas trabajadas. */
const HOUR_BUCKET_FIELDS = ['hrsOrd', 'hrsExtDia', 'hrsNoc', 'hrsExtNoc', 'hrsDomDia', 'hrsExtDomDia', 'hrsDomNoc', 'hrsExtDomNoc'];
const SUM_HOUR_BUCKETS = { $add: HOUR_BUCKET_FIELDS.map((field) => `$${field}`) };

type DateRange = { start: Date; end: Date };
type Grouped<T> = { _id: T; total: number };

/** `YYYY-MM-01` de Bogotá. `month` es base cero, y 12 normaliza al enero siguiente. */
const firstOfMonth = (year: number, month: number) => `${year + Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}-01`;

const getMonthRange = (year: number, month: number): DateRange => ({
    start: bogotaDayStart(firstOfMonth(year, month)),
    end: bogotaDayStart(firstOfMonth(year, month + 1))
});

const getYearRange = (year: number): DateRange => ({
    start: bogotaDayStart(firstOfMonth(year, 0)),
    end: bogotaDayStart(firstOfMonth(year + 1, 0))
});

/**
 * Mes del `date` de la raíz del pipeline, en hora de Bogotá.
 *
 * Sin `timezone` Mongo lo evalúa en UTC. Un evento guardado a medianoche de Bogotá
 * (05:00Z) cae en el mes correcto por casualidad, pero un turno de la noche del
 * último día del mes se iría al mes siguiente. Los límites del rango se cortan con
 * `bogotaDayStart` por lo mismo: filtro y agrupamiento tienen que usar el mismo
 * calendario, y ninguno de los dos puede depender de la zona horaria del host
 * (local es UTC-5, Vercel es UTC).
 */
const byMonth = { $month: { date: '$date', timezone: BOGOTA_TZ } };

const emptyMonthly = () => Array(12).fill(0);

const matchEventsIn = ({ start, end }: DateRange): PipelineStage.Match => ({ $match: { date: { $gte: start, $lt: end } } });

/** Alias del hijo recién unido; los sumandos lo referencian como `$child...`. */
const CHILD = 'child';

/**
 * Suma de un campo de una colección hija (unida por `eventId`) de los eventos del
 * rango, agrupada por `groupId` (null = un solo total).
 *
 * Arranca SIEMPRE en Event, y eso es el punto, no una optimización: la raíz del
 * pipeline sigue siendo el evento, así que el `$date` de `byMonth` es la fecha del
 * EVENTO y no la del documento hijo. El dinero se imputa al mes en que ocurre el
 * evento y no al mes en que se registró el papel: un gasto pagado en diciembre para
 * un evento de enero cuenta en enero. De paso el filtro por fecha cae sobre la única
 * colección indexada por fecha.
 *
 * `unwind` abre los arreglos embebidos del hijo (las secciones e ítems del detalle)
 * antes de sumar.
 */
const childSumByEvents = <T>(range: DateRange, groupId: unknown, from: string, value: string, unwind: string[] = []) =>
    Event.aggregate<Grouped<T>>([
        matchEventsIn(range),
        { $lookup: { from, localField: '_id', foreignField: 'eventId', as: CHILD } },
        { $unwind: `$${CHILD}` },
        ...unwind.map((path): PipelineStage.Unwind => ({ $unwind: path })),
        { $group: { _id: groupId, total: { $sum: value } } }
    ]);

/** Ingresos: `rentalPrice` de los ítems cotizados, que ya es el total de la línea. */
const rentalByEvents = <T>(range: DateRange, groupId: unknown) => childSumByEvents<T>(range, groupId, COLL.eventDetails, `$${CHILD}.section.items.rentalPrice`, [`$${CHILD}.section`, `$${CHILD}.section.items`]);

/** Gastos: `Bill.value`. */
const billsByEvents = <T>(range: DateRange, groupId: unknown) => childSumByEvents<T>(range, groupId, COLL.bills, `$${CHILD}.value`);

/** Costo de horas: `Hour.total`, imputado al mes del evento y no al de `hour.date`. */
const hourCostByEvents = <T>(range: DateRange, groupId: unknown) => childSumByEvents<T>(range, groupId, COLL.hours, `$${CHILD}.total`);

/** Servicios de empleado: `EmployeeService.total`. */
const servicesByEvents = <T>(range: DateRange, groupId: unknown) => childSumByEvents<T>(range, groupId, COLL.employeeServices, `$${CHILD}.total`);

/**
 * Horas trabajadas en el mes calendario, por la fecha del registro.
 *
 * Es la única cifra que NO se imputa al mes del evento, y es deliberado: mide nómina
 * ("cuántas horas puso el personal este mes"), no rentabilidad del evento. El dinero
 * de esas mismas horas sí va al mes del evento, por `hourCostByEvents`, así que las
 * dos cifras de la misma tarjeta pueden hablar de meses distintos.
 */
const hoursWorkedIn = ({ start, end }: DateRange) => Hour.aggregate<{ totalHours: number }>([{ $match: { date: { $gte: start, $lt: end } } }, { $group: { _id: null, totalHours: { $sum: SUM_HOUR_BUCKETS } } }]);

const getCards = async (year: number, month: number) => {
    const range = getMonthRange(year, month);
    const { start, end } = range;

    const [statusCounts, rentalAgg, billAgg, hourCostAgg, serviceAgg, workedAgg] = await Promise.all([
        Event.aggregate<{ _id: string; count: number }>([matchEventsIn(range), { $group: { _id: '$status', count: { $sum: 1 } } }]),
        rentalByEvents<null>(range, null),
        billsByEvents<null>(range, null),
        hourCostByEvents<null>(range, null),
        servicesByEvents<null>(range, null),
        hoursWorkedIn(range)
    ]);

    const statusMap: Record<string, number> = {};
    STATUS_KEYS.forEach((k) => (statusMap[k] = 0));
    statusCounts.forEach((c) => {
        if (statusMap[c._id] !== undefined) statusMap[c._id] = c.count;
    });

    const totalEvents = STATUS_KEYS.reduce((acc, k) => acc + statusMap[k], 0);
    const totalRevenue = rentalAgg[0]?.total || 0;
    const totalBills = billAgg[0]?.total || 0;
    const totalHourCost = hourCostAgg[0]?.total || 0;
    const totalServiceCost = serviceAgg[0]?.total || 0;
    const totalHoursWorked = Math.round((workedAgg[0]?.totalHours || 0) * 100) / 100;
    const totalCost = totalBills + totalHourCost + totalServiceCost;
    const totalUtility = totalRevenue - totalCost;

    return {
        period: { year, month, monthLabel: MONTH_LABELS[month], start, end },
        totalEvents,
        eventsInQuote: statusMap['inQuote'],
        eventsApproved: statusMap['approved'],
        eventsCompleted: statusMap['completed'],
        eventsPending: statusMap['pending'],
        totalHoursWorked,
        totalHourCost,
        totalRevenue,
        totalCost,
        totalUtility
    };
};

const getMonthlyEvents = async (year: number) => {
    const range = getYearRange(year);

    const grouped = await Event.aggregate<{ _id: { month: number; status: string }; count: number }>([
        matchEventsIn(range),
        {
            $group: {
                _id: { month: byMonth, status: '$status' },
                count: { $sum: 1 }
            }
        }
    ]);

    const series: Record<string, number[]> = {};
    STATUS_KEYS.forEach((k) => (series[k] = emptyMonthly()));

    grouped.forEach((g) => {
        const status = g._id.status;
        const idx = g._id.month - 1;
        if (series[status]) series[status][idx] = g.count;
    });

    return {
        labels: MONTH_LABELS,
        datasets: STATUS_KEYS.map((key) => ({
            label: STATUS_LABELS[key],
            backgroundColor: STATUS_COLORS[key],
            borderColor: STATUS_COLORS[key],
            data: series[key]
        }))
    };
};

const getMonthlyUtility = async (year: number) => {
    const range = getYearRange(year);

    const [rentalByMonth, billsByMonth, hourCostByMonth, servicesByMonth] = await Promise.all([
        rentalByEvents<number>(range, byMonth),
        billsByEvents<number>(range, byMonth),
        hourCostByEvents<number>(range, byMonth),
        servicesByEvents<number>(range, byMonth)
    ]);

    const revenues = emptyMonthly();
    const bills = emptyMonthly();
    const hourCosts = emptyMonthly();
    const services = emptyMonthly();

    rentalByMonth.forEach((g) => (revenues[g._id - 1] = g.total || 0));
    billsByMonth.forEach((g) => (bills[g._id - 1] = g.total || 0));
    hourCostByMonth.forEach((g) => (hourCosts[g._id - 1] = g.total || 0));
    servicesByMonth.forEach((g) => (services[g._id - 1] = g.total || 0));

    const costs = bills.map((bill, i) => bill + hourCosts[i] + services[i]);
    const utilities = revenues.map((revenue, i) => revenue - costs[i]);

    return {
        labels: MONTH_LABELS,
        datasets: [
            {
                type: 'bar',
                label: 'Ingresos',
                backgroundColor: '#42A5F5',
                data: revenues
            },
            {
                type: 'bar',
                label: 'Costos',
                backgroundColor: '#EF5350',
                data: costs
            },
            {
                type: 'line',
                label: 'Utilidad',
                borderColor: '#66BB6A',
                backgroundColor: '#66BB6A',
                fill: false,
                tension: 0.4,
                data: utilities
            }
        ]
    };
};

const getMonthlyHours = async (year: number) => {
    const { start, end } = getYearRange(year);

    const grouped = await Hour.aggregate<{ _id: number; totalHours: number }>([
        { $match: { date: { $gte: start, $lt: end } } },
        {
            $group: {
                _id: byMonth,
                totalHours: { $sum: SUM_HOUR_BUCKETS }
            }
        }
    ]);

    const hours = emptyMonthly();
    grouped.forEach((g) => {
        hours[g._id - 1] = Math.round((g.totalHours || 0) * 100) / 100;
    });

    return {
        labels: MONTH_LABELS,
        datasets: [
            {
                label: 'Horas trabajadas',
                backgroundColor: '#7E57C2',
                borderColor: '#7E57C2',
                data: hours
            }
        ]
    };
};

export { getCards, getMonthlyEvents, getMonthlyUtility, getMonthlyHours };
