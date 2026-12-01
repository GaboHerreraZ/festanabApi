import { customers, findCustomerByName } from '../service/customer.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { crudController } from '../../../shared/http/crud-controller';
import { ok } from '../../../shared/http/respond';

const { list: getCustomers, addEdit: addEditCustomer, remove: deleteCustomerById } = crudController(customers, 'Cliente no encontrado');

const getCustomerByName = asyncHandler(async (req, res) => {
    ok(res, await findCustomerByName(req.params.name));
});

export { getCustomers, addEditCustomer, getCustomerByName, deleteCustomerById };
