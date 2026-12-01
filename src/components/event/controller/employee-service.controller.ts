import { employeeServices } from '../service/employee-service.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { crudController } from '../../../shared/http/crud-controller';
import { created, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { EditEmployeeServiceBody, EmployeeServiceBody } from '../event.schema';

const { remove: deleteEmployeeServiceById } = crudController(employeeServices, 'Servicio no encontrado');

const getEmployeeServiceById = asyncHandler(async (req, res) => {
    ok(res, await employeeServices.findAll({ eventId: req.params.eventId }));
});

// Rutas separadas para crear y editar (add-/edit-employee-service), no un add-edit por `_id`.
const addNewEmployeeService = asyncHandler(async (req, res) => {
    const { _id: _ignored, ...data } = req.body as EmployeeServiceBody;

    created(res, await employeeServices.create(data));
});

const editEmployeeService = asyncHandler(async (req, res) => {
    const { _id, ...data } = req.body as EditEmployeeServiceBody;

    const updated = await employeeServices.update(_id, data);
    if (!updated) throw notFound('Servicio no encontrado');

    ok(res, updated);
});

export { addNewEmployeeService, editEmployeeService, deleteEmployeeServiceById, getEmployeeServiceById };
