import { EmployeeService } from '../model/employee-service.model';
import { createBaseService } from '../../../shared/base.service';

/** Servicios cobrados a un empleado dentro de un evento (filas de costo por evento). */
const employeeServices = createBaseService(EmployeeService);

export { employeeServices };
