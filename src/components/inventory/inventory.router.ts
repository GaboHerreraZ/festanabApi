import { Router } from 'express';
import { verifyToken } from '../../middleware/verifyToken';
import { getInventory, addEditItem, getInventoryByName } from './controller/inventory.controller';
import { validate } from '../../shared/http/validate';
import { nameParams, productBody } from './inventory.schema';

const inventoryRouter: Router = Router();

inventoryRouter.get('/get-inventory', verifyToken, getInventory);
inventoryRouter.post('/add-edit-item', verifyToken, validate({ body: productBody }), addEditItem);
inventoryRouter.get('/get-inventory-by-name/:name', verifyToken, validate({ params: nameParams }), getInventoryByName);

export default inventoryRouter;
