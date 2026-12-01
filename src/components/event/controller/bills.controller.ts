import { createBill, deleteBill, getBillsByEventId, updateBill } from '../service/bill.service';
import { IBill } from '../model/bill.model';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { BillBody } from '../event.schema';

const getBillsByEvent = asyncHandler(async (req, res) => {
    ok(res, await getBillsByEventId(req.params.eventId));
});

const createOrUpdateBill = asyncHandler(async (req, res) => {
    const { _id, ...bill } = req.body as BillBody;

    if (!_id) {
        created(res, await createBill(bill as unknown as IBill));
        return;
    }

    const updated = await updateBill(_id, bill as unknown as Partial<IBill>);
    if (!updated) throw notFound('Gasto no encontrado');

    ok(res, updated);
});

const deleteBillById = asyncHandler(async (req, res) => {
    const deleted = await deleteBill(req.params.id);
    if (!deleted) throw notFound('Gasto no encontrado');

    noContent(res);
});

export { getBillsByEvent, createOrUpdateBill, deleteBillById };
