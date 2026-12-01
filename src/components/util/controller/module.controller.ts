import { getAllModules, addNewModule, deleteModule, updateModule } from '../service/module.service';
import { IModule } from '../model/module.model';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { ModuleBody } from '../util.schema';

const getAllModulesAvailable = asyncHandler(async (_req, res) => {
    ok(res, await getAllModules());
});

const addEditModule = asyncHandler(async (req, res) => {
    const { _id, module } = req.body as ModuleBody;

    if (!_id) {
        created(res, await addNewModule(module));
        return;
    }

    const updated = await updateModule({ _id, module } as IModule);
    if (!updated) throw notFound('Módulo no encontrado');

    ok(res, updated);
});

const deleteModuleById = asyncHandler(async (req, res) => {
    const deleted = await deleteModule(req.params.id);
    if (!deleted) throw notFound('Módulo no encontrado');

    noContent(res);
});

export { getAllModulesAvailable, addEditModule, deleteModuleById };
