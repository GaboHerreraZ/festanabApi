import { Router } from 'express';
import { addEditCustomer, getCustomerByName, getCustomers, deleteCustomerById } from './controller/customer.controller';
import { verifyToken } from '../../middleware/verifyToken';
import { validate } from '../../shared/http/validate';
import { idParams } from '../../shared/schemas/common.schema';
import { customerBody, nameParams } from './customer.schema';

const customerRouter: Router = Router();

customerRouter.get('/get-customers', verifyToken, getCustomers);
customerRouter.post('/add-edit-customer', verifyToken, validate({ body: customerBody }), addEditCustomer);
customerRouter.get('/get-customer-by-name/:name', verifyToken, validate({ params: nameParams }), getCustomerByName);
customerRouter.delete('/delete-customer/:id', verifyToken, validate({ params: idParams }), deleteCustomerById);

export default customerRouter;
