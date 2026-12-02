import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/database';
import { Event } from '../components/event/model/event.model';
import { getCards, getMonthlyEvents, getMonthlyHours, getMonthlyUtility } from '../components/event/service/dashboard.service';
import { getTotalsByEvent } from '../components/event/service/event.service';
import { bogotaDayString } from '../util/bogota-time.util';

// Solo lectura. Imprime las cuatro respuestas del dashboard de un año y, al lado, la
// reconciliación evento por evento, para diff entre versiones:
//
//   npm run compare-dashboard -- 2026 > /tmp/antes.json
//
// `reconciliation` suma `getTotalsByEvent` de cada evento del año en doce cubos por el
// mes de `event.date`. Es la fuente de verdad por evento (la que ve la pantalla de
// detalle), así que `delta` dice en qué se separan la gráfica y los eventos que la
// componen. `hourCost` de la gráfica NO incluye el auxilio de transporte y el de los
// eventos sí, por eso se imprime `transportAllowance` aparte: hoy debe ser la única
// diferencia, y cuando el auxilio entre al dashboard el delta debe quedar en cero.

const emptyMonthly = () => Array(12).fill(0);

const round = (value: number) => Math.round(value * 100) / 100;

const run = async () => {
    const year = Number(process.argv.find((arg) => /^\d{4}$/.test(arg)) ?? new Date().getFullYear());

    await connectDB();

    const [utility, events, hours] = await Promise.all([getMonthlyUtility(year), getMonthlyEvents(year), getMonthlyHours(year)]);
    const cards = [];
    for (let month = 0; month < 12; month++) cards.push(await getCards(year, month));

    const revenue = emptyMonthly();
    const bills = emptyMonthly();
    const hourCost = emptyMonthly();
    const transportAllowance = emptyMonthly();
    const eventCount = emptyMonthly();

    const yearEvents = await Event.find({ date: { $ne: null } })
        .sort({ date: 1 })
        .lean();

    for (const event of yearEvents) {
        const day = bogotaDayString(event.date);
        if (!day.startsWith(String(year))) continue;

        const month = Number(day.slice(5, 7)) - 1;
        const totals = await getTotalsByEvent(String(event._id));

        eventCount[month] += 1;
        revenue[month] += totals.totalRentalPrice || 0;
        bills[month] += totals.totalBillValue || 0;
        hourCost[month] += totals.totalHourCost || 0;
        transportAllowance[month] += totals.totalTransportAllowance || 0;
    }

    const chartRevenue: number[] = utility.datasets[0].data;
    const chartCosts: number[] = utility.datasets[1].data;

    const out = {
        year,
        monthlyUtility: utility,
        monthlyEvents: events,
        monthlyHours: hours,
        cards,
        reconciliation: {
            eventCount,
            revenue: revenue.map(round),
            bills: bills.map(round),
            hourCost: hourCost.map(round),
            transportAllowance: transportAllowance.map(round),
            deltaRevenue: chartRevenue.map((value, i) => round(value - revenue[i])),
            // La gráfica suma además los servicios de empleado, que `getTotalsByEvent` no
            // cuenta, así que este delta son los servicios menos el auxilio de transporte.
            deltaCosts: chartCosts.map((value, i) => round(value - (bills[i] + hourCost[i])))
        }
    };

    process.stdout.write(JSON.stringify(out, null, 1));
    await mongoose.disconnect();
};

run().catch(async (error) => {
    console.error('Fallo:', error);
    await mongoose.disconnect();
    process.exit(1);
});
