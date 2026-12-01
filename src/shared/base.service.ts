import { AnyKeys, FilterQuery, Model, UpdateQuery } from 'mongoose';

/**
 * CRUD mínimo sobre un modelo. Las lecturas son `.lean()`; el update corre los
 * validadores del schema. Los bodies llegan ya validados y recortados por zod, así
 * que `create`/`update` reciben solo campos conocidos.
 *
 * Sustituye las siete copias de find / save / findByIdAndUpdate / findByIdAndDelete
 * que había en los servicios de catálogo.
 */
export const createBaseService = <TDoc>(model: Model<TDoc>) => ({
    findAll: (filter: FilterQuery<TDoc> = {}) => model.find(filter).lean(),
    findById: (id: string) => model.findById(id).lean(),
    create: (data: AnyKeys<TDoc>) => model.create(data),
    update: (id: string, data: UpdateQuery<TDoc>) => model.findByIdAndUpdate(id, data, { new: true, runValidators: true }),
    remove: (id: string) => model.findByIdAndDelete(id)
});

export type BaseService<TDoc> = ReturnType<typeof createBaseService<TDoc>>;
