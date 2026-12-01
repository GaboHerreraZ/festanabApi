import { addNewCustomer, updateCustomer, getAllCustomers, findCustomerByName, deleteCustomer } from '../service/customer.service';
import { ICustomer } from '../model/customer.model';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { CustomerBody } from '../customer.schema';

const getCustomers = asyncHandler(async (_req, res) => {
    ok(res, await getAllCustomers());
});

const addEditCustomer = asyncHandler(async (req, res) => {
    const { _id, name, nit } = req.body as CustomerBody;

    if (!_id) {
        created(res, await addNewCustomer(name, nit));
        return;
    }

    const updated = await updateCustomer({ _id, name, nit } as ICustomer);
    if (!updated) throw notFound('Cliente no encontrado');

    ok(res, updated);
});

const getCustomerByName = asyncHandler(async (req, res) => {
    ok(res, await findCustomerByName(req.params.name));
});

const deleteCustomerById = asyncHandler(async (req, res) => {
    const deleted = await deleteCustomer(req.params.id);
    if (!deleted) throw notFound('Cliente no encontrado');

    noContent(res);
});

export { getCustomers, addEditCustomer, getCustomerByName, deleteCustomerById };
