import { createEmployeeService, deleteEmployeeService, getEventEmployeeServiceById, updateEmployeeService } from '../service/employee-service.service';
import { IEmployeeService } from '../model/employee-service.model';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { EditEmployeeServiceBody, EmployeeServiceBody } from '../event.schema';

const addNewEmployeeService = asyncHandler(async (req, res) => {
    const { _id: _ignored, ...data } = req.body as EmployeeServiceBody;

    created(res, await createEmployeeService(data as unknown as IEmployeeService));
});

const editEmployeeService = asyncHandler(async (req, res) => {
    const updated = await updateEmployeeService(req.body as EditEmployeeServiceBody as unknown as IEmployeeService);
    if (!updated) throw notFound('Servicio no encontrado');

    ok(res, updated);
});

const deleteEmployeeServiceById = asyncHandler(async (req, res) => {
    const deleted = await deleteEmployeeService(req.params.id);
    if (!deleted) throw notFound('Servicio no encontrado');

    noContent(res);
});

const getEmployeeServiceById = asyncHandler(async (req, res) => {
    ok(res, await getEventEmployeeServiceById(req.params.eventId));
});

export { addNewEmployeeService, editEmployeeService, deleteEmployeeServiceById, getEmployeeServiceById };
