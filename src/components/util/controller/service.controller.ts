import { getAllServices, addNewService, deleteService, updateService } from '../service/service.service';
import { IService } from '../model/service.model';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { ServiceBody } from '../util.schema';

const getAllServicesAvailable = asyncHandler(async (_req, res) => {
    ok(res, await getAllServices());
});

const addEditService = asyncHandler(async (req, res) => {
    const { _id, service, price, description } = req.body as ServiceBody;

    if (!_id) {
        created(res, await addNewService(service, price, description ?? ''));
        return;
    }

    const updated = await updateService({ _id, service, price, description } as IService);
    if (!updated) throw notFound('Servicio no encontrado');

    ok(res, updated);
});

const deleteServiceById = asyncHandler(async (req, res) => {
    const deleted = await deleteService(req.params.id);
    if (!deleted) throw notFound('Servicio no encontrado');

    noContent(res);
});

export { getAllServicesAvailable, addEditService, deleteServiceById };
