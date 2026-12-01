import { Router } from 'express';
import { verifyToken } from '../../middleware/verifyToken';
import { getAppSetting, updateAppSetting } from './controller/setting.controller';
import { validate } from '../../shared/http/validate';
import { settingBody } from './setting.schema';

const settingRouter: Router = Router();

// Configuración general (documento singleton de recargos y auxilio)
settingRouter.get('/setting', verifyToken, getAppSetting);
settingRouter.post('/setting', verifyToken, validate({ body: settingBody }), updateAppSetting);

export default settingRouter;
