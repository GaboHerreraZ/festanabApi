import mongoose, { FilterQuery } from 'mongoose';
import { Hour, IHour } from '../model/hour.model';
import { EmployeeService } from '../model/employee-service.model';
import { Employee } from '../../employee/model/employee.model';
import { getSetting } from '../../setting/service/setting.service';
import { COLL } from '../../../shared/collections';
import { AllowanceRecord, EmployeeAllowance, bogotaDaysToInstantRange, computeEmployeeAllowance, daysTouchedByRecords } from '../../../util/transport-allowance.util';

const createHour = async (hour: IHour) => {
    return await Hour.create(hour);
};

const updateHour = async (hour: IHour) => {
    return await Hour.findByIdAndUpdate(hour._id, hour, { new: true, runValidators: true });
};

const findOverlappingHour = async (params: { eventId: string | mongoose.Types.ObjectId; employeeId: string | mongoose.Types.ObjectId; startTime: Date; endTime: Date; excludeId?: string | mongoose.Types.ObjectId }) => {
    const { eventId, employeeId, startTime, endTime, excludeId } = params;

    const query: FilterQuery<IHour> = {
        eventId,
        employeeId,
        endTime: { $ne: null, $gt: startTime },
        startTime: { $lt: endTime }
    };

    if (excludeId) {
        query._id = { $ne: excludeId };
    }

    return await Hour.findOne(query).lean();
};

const getEmployeeEventsByCc = async (cc: string) => {
    const ccNumber = Number(cc);

    return await Employee.aggregate([
        { $match: { cc: ccNumber } },
        {
            $lookup: {
                from: COLL.eventEmployees,
                localField: '_id',
                foreignField: 'employeeId',
                as: 'assignments'
            }
        },
        { $unwind: '$assignments' },
        {
            $lookup: {
                from: COLL.events,
                localField: 'assignments.eventId',
                foreignField: '_id',
                as: 'event'
            }
        },
        { $unwind: { path: '$event', preserveNullAndEmptyArrays: false } },
        { $match: { 'event.status': 'approved' } },
        {
            $lookup: {
                from: COLL.hours,
                let: { eventId: '$event._id', employeeId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [{ $eq: ['$eventId', '$$eventId'] }, { $eq: ['$employeeId', '$$employeeId'] }]
                            }
                        }
                    },
                    {
                        $project: {
                            _id: 1,
                            startTime: 1,
                            endTime: 1,
                            approved: 1,
                            approvedAt: 1,
                            observations: 1
                        }
                    }
                ],
                as: 'hours'
            }
        },
        {
            $project: {
                _id: 0,
                eventId: '$event._id',
                employeeId: '$_id',
                employee: '$name',
                cc: '$cc',
                hourPrice: '$hourPrice',
                owner: '$event.owner',
                description: '$event.description',
                location: '$event.location',
                date: '$event.date',
                status: '$event.status',
                assignedAt: '$assignments.assignedAt',
                hours: 1
            }
        }
    ]);
};

const getEventHourById = async (eventId: string) => {
    const id = new mongoose.Types.ObjectId(eventId);

    return await Hour.aggregate([
        { $match: { eventId: id } },
        {
            $group: {
                _id: '$employeeId',
                employeeId: { $first: '$employeeId' },
                employee: { $first: '$employee' },
                cc: { $first: '$cc' },
                horas: { $push: '$$ROOT' }
            }
        }
    ]);
};

const deleteHour = async (hourId: string) => {
    return await Hour.findByIdAndDelete(hourId);
};

const setHourApproval = async (hourId: string, approved: boolean, userId: string, observations: string | null) => {
    const trimmed = observations?.trim() || null;
    const finalObservations = approved && !trimmed ? 'Horas aprobadas' : trimmed;

    return await Hour.findByIdAndUpdate(
        hourId,
        {
            approved,
            approvedBy: userId,
            approvedAt: new Date(),
            observations: finalObservations
        },
        { new: true }
    );
};

const deleteHourByEventId = async (eventId: string) => {
    return await Hour.deleteMany({ eventId });
};

const groupRecordsByEmployee = (records: AllowanceRecord[]) => {
    const byEmployee = new Map<string, AllowanceRecord[]>();

    for (const record of records) {
        const key = String((record as { employeeId?: unknown }).employeeId ?? '');
        if (!key) continue;

        const list = byEmployee.get(key) ?? [];
        list.push(record);
        byEmployee.set(key, list);
    }

    return byEmployee;
};

/**
 * Every record of these employees overlapping `days`, in ANY event, grouped by
 * employee. One query for all of them instead of one per employee. Queried by
 * overlap rather than by `startTime` falling in the window, so a shift that starts
 * the previous evening and crosses midnight is still counted.
 */
const findEmployeesRecordsOnDays = async (employeeIds: string[], days: string[]) => {
    const range = bogotaDaysToInstantRange(days);
    if (!range || !employeeIds.length) return new Map<string, AllowanceRecord[]>();

    const records = await Hour.find({
        employeeId: { $in: employeeIds },
        startTime: { $lt: range.to },
        $or: [{ endTime: null }, { endTime: { $gt: range.from } }]
    }).lean();

    return groupRecordsByEmployee(records);
};

/**
 * Transport allowance of every employee of one event, from the event's own hour
 * records. The cross-event lookup spans the union of all days touched: a superset
 * is harmless because computeEmployeeAllowance only pays the days this event has.
 */
const computeEventAllowances = async (eventId: string, eventHours: AllowanceRecord[], auxPerDay: number) => {
    const byEmployee = groupRecordsByEmployee(eventHours);
    const onThoseDays = await findEmployeesRecordsOnDays([...byEmployee.keys()], daysTouchedByRecords(eventHours));

    const allowances = new Map<string, EmployeeAllowance>();
    for (const [employeeId, recordsThisEvent] of byEmployee) {
        const found = onThoseDays.get(employeeId) ?? [];
        allowances.set(employeeId, computeEmployeeAllowance(recordsThisEvent, found.length ? found : recordsThisEvent, auxPerDay, eventId));
    }

    return allowances;
};

/** Total transport allowance this event owes, across all of its employees. */
const getEventTransportAllowance = async (eventId: string, eventHours?: AllowanceRecord[]) => {
    const settings = await getSetting();
    const auxPerDay = settings?.auxiliaryTrasport ?? 0;
    if (!auxPerDay) return 0;

    const hours = eventHours ?? (await Hour.find({ eventId }).lean());
    const allowances = await computeEventAllowances(eventId, hours, auxPerDay);

    let total = 0;
    for (const allowance of allowances.values()) total += allowance.transportAllowance;

    return total;
};

interface EmployeeRollup {
    _id: mongoose.Types.ObjectId;
    employeeId: mongoose.Types.ObjectId;
    employee: string;
    cc: string;
    hours: IHour[];
    totalHours: number;
    services: unknown[];
    totalServices: number;
    grandTotal: number;
    transportDays?: number;
    transportAllowance?: number;
    legacyTransportDays?: number;
}

/**
 * Adds each employee's transport allowance to an event roll-up.
 *
 * Done in JS rather than inside the pipeline on purpose: the rule needs every event
 * the employee worked those days, so expressing it as a cross-event $lookup with
 * per-day ownership would be unreadable, and there are no tests here to back it up.
 */
const attachTransportAllowance = async (employees: EmployeeRollup[], eventId: string) => {
    const settings = await getSetting();
    const auxPerDay = settings?.auxiliaryTrasport ?? 0;

    const eventHours = employees.flatMap((employee) => employee.hours ?? []);
    const allowances = await computeEventAllowances(eventId, eventHours, auxPerDay);

    for (const employee of employees) {
        const allowance = allowances.get(String(employee.employeeId)) ?? { transportDays: 0, transportAllowance: 0, legacyDays: 0 };

        employee.transportDays = allowance.transportDays;
        employee.transportAllowance = allowance.transportAllowance;
        employee.legacyTransportDays = allowance.legacyDays;
        employee.grandTotal = (employee.grandTotal ?? 0) + allowance.transportAllowance;
    }

    return employees;
};

type HourGroup = { _id: mongoose.Types.ObjectId; employee: string; cc: string; hours: IHour[]; totalHours: number };
type ServiceGroup = { _id: mongoose.Types.ObjectId; employee: string; cc: string; services: unknown[]; totalServices: number };

/**
 * One entry per employee of the event with their hours, their services and the
 * totals of each. Two grouped reads merged in memory: cheaper than the previous
 * $unionWith + two $lookup back into the same collections, and no collection name
 * literals involved.
 */
async function getEmployeeWithRecords(eventId: string) {
    const id = new mongoose.Types.ObjectId(eventId);

    const [hourGroups, serviceGroups] = await Promise.all([
        Hour.aggregate<HourGroup>([
            { $match: { eventId: id } },
            {
                $group: {
                    _id: '$employeeId',
                    employee: { $first: '$employee' },
                    cc: { $first: '$cc' },
                    hours: { $push: '$$ROOT' },
                    totalHours: { $sum: '$total' }
                }
            }
        ]),
        EmployeeService.aggregate<ServiceGroup>([
            { $match: { eventId: id } },
            {
                $group: {
                    _id: '$employeeId',
                    employee: { $first: '$employee' },
                    cc: { $first: '$cc' },
                    services: { $push: '$$ROOT' },
                    totalServices: { $sum: '$total' }
                }
            }
        ])
    ]);

    const rollups = new Map<string, EmployeeRollup>();

    const rollupFor = (group: { _id: mongoose.Types.ObjectId; employee: string; cc: string }) => {
        const key = String(group._id);
        let rollup = rollups.get(key);

        if (!rollup) {
            rollup = { _id: group._id, employeeId: group._id, employee: group.employee, cc: group.cc, hours: [], totalHours: 0, services: [], totalServices: 0, grandTotal: 0 };
            rollups.set(key, rollup);
        }

        return rollup;
    };

    for (const group of hourGroups) {
        const rollup = rollupFor(group);
        rollup.hours = group.hours;
        rollup.totalHours = group.totalHours;
    }

    for (const group of serviceGroups) {
        const rollup = rollupFor(group);
        rollup.services = group.services;
        rollup.totalServices = group.totalServices;
    }

    for (const rollup of rollups.values()) {
        rollup.grandTotal = rollup.totalHours + rollup.totalServices;
    }

    // El auxilio de transporte se paga una vez por empleado por día, así que se
    // resuelve aquí y se suma al grandTotal. totalHours queda como costo de horas.
    return await attachTransportAllowance([...rollups.values()], eventId);
}

export { createHour, updateHour, getEventHourById, deleteHour, deleteHourByEventId, getEmployeeWithRecords, getEventTransportAllowance, setHourApproval, getEmployeeEventsByCc, findOverlappingHour };
