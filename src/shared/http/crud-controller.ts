import { AnyKeys, UpdateQuery } from 'mongoose';
import { BaseService } from '../base.service';
import { asyncHandler } from './async-handler';
import { created, noContent, ok } from './respond';
import { notFound } from './http-error';

type CrudService<TDoc> = Pick<BaseService<TDoc>, 'findAll' | 'create' | 'update' | 'remove'>;

/**
 * Handlers de lista, add-edit y borrado para un catálogo. `add-edit-*` crea cuando
 * el body no trae `_id` (201) y actualiza cuando lo trae (200), como espera el
 * cliente. El body debe venir validado por zod en el router.
 */
export const crudController = <TDoc>(service: CrudService<TDoc>, notFoundMessage: string) => ({
    list: asyncHandler(async (_req, res) => {
        ok(res, await service.findAll());
    }),

    addEdit: asyncHandler(async (req, res) => {
        const { _id, ...fields } = req.body as { _id?: string } & Record<string, unknown>;

        if (!_id) {
            created(res, await service.create(fields as AnyKeys<TDoc>));
            return;
        }

        const updated = await service.update(_id, fields as UpdateQuery<TDoc>);
        if (!updated) throw notFound(notFoundMessage);

        ok(res, updated);
    }),

    remove: asyncHandler(async (req, res) => {
        const deleted = await service.remove(req.params.id);
        if (!deleted) throw notFound(notFoundMessage);

        noContent(res);
    })
});
