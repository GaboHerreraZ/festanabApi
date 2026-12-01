import { getAllEmployees, addNewEmployee, updateEmployee, deleteEmployee } from '../service/employee.service';
import { IEmployee } from '../model/employee.model';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { EmployeeBody } from '../employee.schema';

const getEmployees = asyncHandler(async (_req, res) => {
    ok(res, await getAllEmployees());
});

const addEditEmployee = asyncHandler(async (req, res) => {
    const { _id, name, cc, hourPrice } = req.body as EmployeeBody;

    if (!_id) {
        created(res, await addNewEmployee(name, cc, hourPrice));
        return;
    }

    const updated = await updateEmployee({ _id, name, cc, hourPrice } as IEmployee);
    if (!updated) throw notFound('Empleado no encontrado');

    ok(res, updated);
});

const deleteEmployeeById = asyncHandler(async (req, res) => {
    const deleted = await deleteEmployee(req.params.id);
    if (!deleted) throw notFound('Empleado no encontrado');

    noContent(res);
});

export { getEmployees, addEditEmployee, deleteEmployeeById };
