import { EventEmployee, IEventEmployee } from '../model/event-employee.model';
import { Hour } from '../model/hour.model';

const assignEmployeeToEvent = async (data: Partial<IEventEmployee>) => {
    return await EventEmployee.create(data);
};

const getEmployeesByEventId = async (eventId: string) => {
    return await EventEmployee.find({ eventId }).populate('employeeId').lean();
};

/** Quita la asignación y las horas de ese empleado en el evento. */
const deleteEventEmployeeById = async (id: string) => {
    const assignment = await EventEmployee.findByIdAndDelete(id).lean();

    if (!assignment) return null;

    const hoursDeleted = await Hour.deleteMany({
        eventId: assignment.eventId,
        employeeId: assignment.employeeId
    });

    return { assignment, hoursDeleted: hoursDeleted.deletedCount };
};

export { assignEmployeeToEvent, getEmployeesByEventId, deleteEventEmployeeById };
