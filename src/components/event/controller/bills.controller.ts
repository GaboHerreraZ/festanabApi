import { bills } from '../service/bill.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { crudController } from '../../../shared/http/crud-controller';
import { ok } from '../../../shared/http/respond';

const { addEdit: createOrUpdateBill, remove: deleteBillById } = crudController(bills, 'Gasto no encontrado');

const getBillsByEvent = asyncHandler(async (req, res) => {
    ok(res, await bills.findAll({ eventId: req.params.eventId }));
});

export { getBillsByEvent, createOrUpdateBill, deleteBillById };
