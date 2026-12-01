import { modules } from '../service/module.service';
import { crudController } from '../../../shared/http/crud-controller';

const { list: getAllModulesAvailable, addEdit: addEditModule, remove: deleteModuleById } = crudController(modules, 'Módulo no encontrado');

export { getAllModulesAvailable, addEditModule, deleteModuleById };
