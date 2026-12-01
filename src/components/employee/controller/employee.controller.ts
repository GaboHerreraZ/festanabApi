import { employees } from '../service/employee.service';
import { crudController } from '../../../shared/http/crud-controller';

const { list: getEmployees, addEdit: addEditEmployee, remove: deleteEmployeeById } = crudController(employees, 'Empleado no encontrado');

export { getEmployees, addEditEmployee, deleteEmployeeById };
