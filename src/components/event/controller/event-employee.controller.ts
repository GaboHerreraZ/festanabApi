import { assignEmployeeToEvent, getEmployeesByEventId, deleteEventEmployeeById } from '../service/event-employee.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { EventEmployeeBody } from '../event.schema';

// Asignar dos veces al mismo empleado choca con el índice único y sale como 409.
const addEventEmployee = asyncHandler(async (req, res) => {
    const { eventId, employeeId } = req.body as EventEmployeeBody;

    created(res, await assignEmployeeToEvent({ eventId, employeeId }));
});

const getEventEmployees = asyncHandler(async (req, res) => {
    ok(res, await getEmployeesByEventId(req.params.eventId));
});

const deleteEventEmployee = asyncHandler(async (req, res) => {
    const deleted = await deleteEventEmployeeById(req.params.id);
    if (!deleted) throw notFound('Asignación no encontrada');

    noContent(res);
});

export { addEventEmployee, getEventEmployees, deleteEventEmployee };
