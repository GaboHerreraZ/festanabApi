import { products, findProductsByName } from '../service/inventory.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { crudController } from '../../../shared/http/crud-controller';
import { ok } from '../../../shared/http/respond';

const { list: getInventory, addEdit: addEditItem } = crudController(products, 'Producto no encontrado');

const getInventoryByName = asyncHandler(async (req, res) => {
    ok(res, await findProductsByName(req.params.name));
});

export { getInventory, addEditItem, getInventoryByName };
