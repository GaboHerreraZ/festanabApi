import { PipelineStage } from 'mongoose';
import { Event } from '../model/event.model';
import { Hour } from '../model/hour.model';
import { COLL } from '../../../shared/collections';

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

const getMonthRange = (year: number, month: number): DateRange => ({
    start: new Date(year, month, 1, 0, 0, 0, 0),
    end: new Date(year, month + 1, 1, 0, 0, 0, 0)
});

const getYearRange = (year: number): DateRange => ({
    start: new Date(year, 0, 1, 0, 0, 0, 0),
    end: new Date(year + 1, 0, 1, 0, 0, 0, 0)
});

const emptyMonthly = () => Array(12).fill(0);

const matchEventsIn = ({ start, end }: DateRange): PipelineStage.Match => ({ $match: { date: { $gte: start, $lt: end } } });

/**
 * Suma de rentalPrice de los ítems cotizados de los eventos del rango, agrupada
 * por `groupId` (null = un solo total). Arranca en Event, que es la colección
 * filtrable por fecha e indexada, en vez de recorrer todos los detalles.
 */
const rentalByEvents = <T>(range: DateRange, groupId: unknown) =>
    Event.aggregate<Grouped<T>>([
        matchEventsIn(range),
        { $lookup: { from: COLL.eventDetails, localField: '_id', foreignField: 'eventId', as: 'detail' } },
        { $unwind: '$detail' },
        { $unwind: '$detail.section' },
        { $unwind: '$detail.section.items' },
        { $group: { _id: groupId, total: { $sum: '$detail.section.items.rentalPrice' } } }
    ]);

/** Suma de gastos (Bill.value) de los eventos del rango, agrupada por `groupId`. */
const billsByEvents = <T>(range: DateRange, groupId: unknown) =>
    Event.aggregate<Grouped<T>>([matchEventsIn(range), { $lookup: { from: COLL.bills, localField: '_id', foreignField: 'eventId', as: 'bill' } }, { $unwind: '$bill' }, { $group: { _id: groupId, total: { $sum: '$bill.value' } } }]);

const getCards = async (year: number, month: number) => {
    const range = getMonthRange(year, month);
    const { start, end } = range;

    const [statusCounts, rentalAgg, billAgg, hourAgg] = await Promise.all([
        Event.aggregate<{ _id: string; count: number }>([matchEventsIn(range), { $group: { _id: '$status', count: { $sum: 1 } } }]),
        rentalByEvents<null>(range, null),
        billsByEvents<null>(range, null),
        Hour.aggregate<{ totalHours: number; totalHourCost: number }>([
            { $match: { date: { $gte: start, $lt: end } } },
            {
                $group: {
                    _id: null,
                    totalHours: { $sum: SUM_HOUR_BUCKETS },
                    totalHourCost: { $sum: '$total' }
                }
            }
        ])
    ]);

    const statusMap: Record<string, number> = {};
    STATUS_KEYS.forEach((k) => (statusMap[k] = 0));
    statusCounts.forEach((c) => {
        if (statusMap[c._id] !== undefined) statusMap[c._id] = c.count;
    });

    const totalEvents = STATUS_KEYS.reduce((acc, k) => acc + statusMap[k], 0);
    const totalRevenue = rentalAgg[0]?.total || 0;
    const totalBills = billAgg[0]?.total || 0;
    const totalHoursWorked = Math.round((hourAgg[0]?.totalHours || 0) * 100) / 100;
    const totalHourCost = hourAgg[0]?.totalHourCost || 0;
    const totalCost = totalBills + totalHourCost;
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
                _id: { month: { $month: '$date' }, status: '$status' },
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
    const byMonth = { $month: '$date' };

    const [rentalByMonth, billsByMonth, hoursByMonth] = await Promise.all([
        rentalByEvents<number>(range, byMonth),
        billsByEvents<number>(range, byMonth),
        Hour.aggregate<{ _id: number; totalHourCost: number }>([
            { $match: { date: { $gte: range.start, $lt: range.end } } },
            {
                $group: {
                    _id: byMonth,
                    totalHourCost: { $sum: '$total' }
                }
            }
        ])
    ]);

    const revenues = emptyMonthly();
    const bills = emptyMonthly();
    const hourCosts = emptyMonthly();

    rentalByMonth.forEach((g) => (revenues[g._id - 1] = g.total || 0));
    billsByMonth.forEach((g) => (bills[g._id - 1] = g.total || 0));
    hoursByMonth.forEach((g) => (hourCosts[g._id - 1] = g.totalHourCost || 0));

    const costs = bills.map((b, i) => b + hourCosts[i]);
    const utilities = revenues.map((r, i) => r - costs[i]);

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
                _id: { $month: '$date' },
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
