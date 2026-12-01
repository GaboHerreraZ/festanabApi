import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/database';
import { Employee } from '../components/employee/model/employee.model';
import { EventDetail } from '../components/event/model/event-detail.model';
import { EventBilling } from '../components/event/model/event-billing.model';
import { EventEmployee } from '../components/event/model/event-employee.model';

/**
 * Solo lectura. Reporta los documentos que violarían los índices únicos que
 * declaran los modelos (EventDetail.eventId, EventBilling.event._id,
 * EventEmployee eventId+employeeId, Employee.cc). Si aquí sale algo, Mongo no
 * podrá construir ese índice hasta que se limpie a mano.
 *
 *   npm run find-duplicates
 */

type DupGroup = { _id: unknown; count: number; ids: unknown[] };

const findDuplicates = async (model: mongoose.Model<unknown>, groupBy: Record<string, string>): Promise<DupGroup[]> =>
    model.aggregate<DupGroup>([{ $group: { _id: groupBy, count: { $sum: 1 }, ids: { $push: '$_id' } } }, { $match: { count: { $gt: 1 } } }, { $sort: { count: -1 } }]);

const report = (label: string, groups: DupGroup[]) => {
    if (!groups.length) {
        console.log(`OK   ${label}: sin duplicados`);
        return;
    }

    console.log(`DUP  ${label}: ${groups.length} grupo(s) duplicado(s)`);
    for (const group of groups) {
        console.log(`     ${JSON.stringify(group._id)} x${group.count} -> ${group.ids.map(String).join(', ')}`);
    }
};

const run = async () => {
    await connectDB();

    report('EventDetail.eventId', await findDuplicates(EventDetail as mongoose.Model<unknown>, { eventId: '$eventId' }));
    report('EventBilling.event._id', await findDuplicates(EventBilling as mongoose.Model<unknown>, { eventId: '$event._id' }));
    report('EventEmployee.eventId+employeeId', await findDuplicates(EventEmployee as mongoose.Model<unknown>, { eventId: '$eventId', employeeId: '$employeeId' }));
    report('Employee.cc', await findDuplicates(Employee as mongoose.Model<unknown>, { cc: '$cc' }));

    await mongoose.disconnect();
};

run().catch(async (error) => {
    console.error('Fallo:', error);
    try {
        await mongoose.disconnect();
    } catch {
        // Ya se está saliendo con error; no hay nada más que hacer.
    }
    process.exit(1);
});
