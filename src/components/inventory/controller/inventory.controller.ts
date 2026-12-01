import { getAllInventory, addNewItemToInventory, updateInventoryItem, findProductsByName } from '../service/inventory.service';
import { IProduct } from '../model/inventory.model';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { ProductBody } from '../inventory.schema';

const getInventory = asyncHandler(async (_req, res) => {
    ok(res, await getAllInventory());
});

const getInventoryByName = asyncHandler(async (req, res) => {
    ok(res, await findProductsByName(req.params.name));
});

const addEditItem = asyncHandler(async (req, res) => {
    const { _id, name, quantity, rentalPrice, description } = req.body as ProductBody;

    if (!_id) {
        created(res, await addNewItemToInventory(name, quantity, rentalPrice, description));
        return;
    }

    const updated = await updateInventoryItem({ _id, name, quantity, rentalPrice, description } as IProduct);
    if (!updated) throw notFound('Producto no encontrado');

    ok(res, updated);
});

export { getInventory, addEditItem, getInventoryByName };
