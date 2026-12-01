import { Router } from 'express';
import mongoose from 'mongoose';
import { verifyToken } from '../../middleware/verifyToken';
import { getAllModulesAvailable, addEditModule, deleteModuleById } from './controller/module.controller';
import { addEditService, deleteServiceById, getAllServicesAvailable } from './controller/service.controller';

const utilRouter: Router = Router();

//Module
utilRouter.get('/module/all', verifyToken, getAllModulesAvailable);
utilRouter.post('/module/add-edit-module', verifyToken, addEditModule);
utilRouter.delete('/module/delete-module/:id', verifyToken, deleteModuleById);

//Service
utilRouter.get('/services/all', verifyToken, getAllServicesAvailable);
utilRouter.post('/services/add-edit-service', verifyToken, addEditService);
utilRouter.delete('/services/delete-service/:id', verifyToken, deleteServiceById);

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
