import { Router } from 'express';
import { verifyToken } from '../../middleware/verifyToken';
import { getEmployees, addEditEmployee, deleteEmployeeById } from './controller/employee.controller';
import { validate } from '../../shared/http/validate';
import { idParams } from '../../shared/schemas/common.schema';
import { employeeBody } from './employee.schema';

const employeeRouter: Router = Router();

employeeRouter.get('/get-employees', verifyToken, getEmployees);
employeeRouter.post('/add-edit-employee', verifyToken, validate({ body: employeeBody }), addEditEmployee);
employeeRouter.delete('/delete-employee/:id', verifyToken, validate({ params: idParams }), deleteEmployeeById);

export default employeeRouter;
