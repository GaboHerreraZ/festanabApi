import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/database';
import { Event } from '../components/event/model/event.model';
import { Hour } from '../components/event/model/hour.model';
import { getEmployeeWithRecords } from '../components/event/service/hour.service';
import { getTotalsByEvent } from '../components/event/service/event.service';

// Solo lectura. Imprime JSON canónico (llaves ordenadas) de la liquidación
// recalculada y los totales de los eventos más recientes, para diff entre versiones.

const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === 'object') {
        if (value instanceof Date) return value.toISOString();
        if (value instanceof mongoose.Types.ObjectId) return String(value);
        const entries = Object.entries(value as Record<string, unknown>)
            .filter(([key]) => !['createdAt', 'updatedAt', '__v'].includes(key))
            .sort(([a], [b]) => a.localeCompare(b));
        return Object.fromEntries(entries.map(([k, v]) => [k, canonical(v)]));
    }
    return value;
};

const run = async () => {
    await connectDB();

    // Los ocho eventos con más registros de horas: ahí es donde el roll-up tiene algo que comparar.
    // Con --open se limita a eventos no finalizados, donde el auxilio por día se calcula de verdad.
    const onlyOpen = process.argv.includes('--open');
    const statusFilter = onlyOpen ? { status: { $ne: 'completed' } } : {};
    const candidateIds = await Event.distinct('_id', statusFilter);
    const busiest = await Hour.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([{ $match: { eventId: { $in: candidateIds } } }, { $group: { _id: '$eventId', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 8 }]);
    const events = await Event.find({ _id: { $in: busiest.map((b) => b._id) } })
        .sort({ _id: 1 })
        .lean();

    const out: Record<string, unknown> = {};
    for (const event of events) {
        const id = String(event._id);
        const rollup = (await getEmployeeWithRecords(id)) as Array<{ employeeId: unknown; hours: Array<{ _id: unknown }>; services: Array<{ _id: unknown }> }>;
        rollup.sort((a, b) => String(a.employeeId).localeCompare(String(b.employeeId)));
        for (const entry of rollup) {
            entry.hours.sort((a, b) => String(a._id).localeCompare(String(b._id)));
            entry.services.sort((a, b) => String(a._id).localeCompare(String(b._id)));
        }
        out[id] = { status: event.status, totals: canonical(await getTotalsByEvent(id)), rollup: canonical(rollup) };
    }

    process.stdout.write(JSON.stringify(out, null, 1));
    await mongoose.disconnect();
};

run().catch(async (error) => {
    console.error('Fallo:', error);
    await mongoose.disconnect();
    process.exit(1);
});
