import { serviceCatalog } from '../service/service.service';
import { crudController } from '../../../shared/http/crud-controller';

const { list: getAllServicesAvailable, addEdit: addEditService, remove: deleteServiceById } = crudController(serviceCatalog, 'Servicio no encontrado');

export { getAllServicesAvailable, addEditService, deleteServiceById };
