import { Router } from 'express';
import mongoose from 'mongoose';
import { verifyToken } from '../../middleware/verifyToken';
import { validate } from '../../shared/http/validate';
import { idParams } from '../../shared/schemas/common.schema';
import { moduleBody, serviceBody } from './util.schema';
import { getAllModulesAvailable, addEditModule, deleteModuleById } from './controller/module.controller';
import { addEditService, deleteServiceById, getAllServicesAvailable } from './controller/service.controller';

const utilRouter: Router = Router();

//Module
utilRouter.get('/module/all', verifyToken, getAllModulesAvailable);
utilRouter.post('/module/add-edit-module', verifyToken, validate({ body: moduleBody }), addEditModule);
utilRouter.delete('/module/delete-module/:id', verifyToken, validate({ params: idParams }), deleteModuleById);

//Service
utilRouter.get('/services/all', verifyToken, getAllServicesAvailable);
utilRouter.post('/services/add-edit-service', verifyToken, validate({ body: serviceBody }), addEditService);
utilRouter.delete('/services/delete-service/:id', verifyToken, validate({ params: idParams }), deleteServiceById);

// Healthcheck público: no toca Mongo, solo informa el estado de la conexión.
utilRouter.get('/version', (_req, res) => {
    res.status(200).json({
        data: {
            status: 'ok',
            commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
            dbState: mongoose.STATES[mongoose.connection.readyState],
            uptime: Math.round(process.uptime())
        }
    });
});

export default utilRouter;
