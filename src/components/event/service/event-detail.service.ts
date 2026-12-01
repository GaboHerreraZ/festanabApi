import mongoose from 'mongoose';
import { EventDetail, IEventDetail } from '../model/event-detail.model';
import { exactRegex } from '../../../util/escape-regex.util';

const LOGISTICS_ITEMS = ['Transporte', 'Materiales', 'Alimentación', 'Mano de obra', 'Diseño', 'Bono'];
const AIU_ITEMS = ['Utilidad', 'Administración', 'Imprevistos', 'Contabilidad', 'Gestión'];

const seedItem = (name: string) => ({
    _id: new mongoose.Types.ObjectId(),
    name,
    description: '',
    quantity: 1,
    rentalPrice: 0,
    costPrice: 0,
    done: false,
    disabled: false,
    owner: 'Propio' as const
});

/** Secciones con las que nace el detalle de cotización de todo evento. */
const buildDefaultSections = () => [
    {
        _id: new mongoose.Types.ObjectId(),
        name: 'Logistica',
        description: '',
        type: 'admin' as const,
        items: LOGISTICS_ITEMS.map(seedItem)
    },
    {
        _id: new mongoose.Types.ObjectId(),
        name: 'Administración , Imprevistos y Utilidad',
        description: '',
        type: 'admin' as const,
        items: AIU_ITEMS.map(seedItem)
    }
];

/**
 * Detalle de un evento, creado con las secciones por defecto si no existe. Un solo
 * upsert atómico: dos cargas simultáneas de la pantalla ya no pueden crear dos
 * detalles para el mismo evento (y el índice unique de eventId lo garantiza).
 */
const getEventDetailByEventId = async (eventId: string) => {
    const now = new Date();
    // timestamps: false — si no, cada lectura escribiría updatedAt. Las fechas van solo en el insert.
    return await EventDetail.findOneAndUpdate({ eventId }, { $setOnInsert: { section: buildDefaultSections(), createdAt: now, updatedAt: now } }, { upsert: true, new: true, timestamps: false }).lean();
};

const addNewEventDetail = async (event: IEventDetail) => {
    const newEventDetail = new EventDetail(event);
    await newEventDetail.save();
    return newEventDetail;
};

const addSection = async (eventId: string, sectionName: string) => {
    const newSection = {
        _id: new mongoose.Types.ObjectId(),
        name: sectionName,
        description: '',
        type: 'client',
        items: []
    };

    const updated = await EventDetail.findOneAndUpdate({ eventId }, { $push: { section: newSection } });

    // null = el evento no tiene detalle; antes se respondía éxito sin haber escrito nada.
    return updated ? newSection : null;
};

const deleteSection = async (eventId: string, sectionId: string) => {
    const result = await EventDetail.updateOne(
        { eventId: new mongoose.Types.ObjectId(eventId) },
        {
            $pull: {
                section: { _id: new mongoose.Types.ObjectId(sectionId) }
            }
        }
    );

    return result;
};

const editSectionDescription = async (eventId: string, sectionId: string, description: string) => {
    const eventDetail = await EventDetail.findOneAndUpdate(
        {
            eventId,
            'section._id': new mongoose.Types.ObjectId(sectionId)
        },
        {
            $set: {
                'section.$.description': description
            }
        },
        { new: true }
    );

    return eventDetail;
};

const checkSectionExists = async (eventId: string, name: string) => {
    const exists = await EventDetail.aggregate([
        { $match: { eventId: new mongoose.Types.ObjectId(eventId) } },
        { $unwind: '$section' },
        {
            $match: {
                'section.name': { $regex: exactRegex(name) }
            }
        },
        { $limit: 1 }
    ]);

    return exists.length > 0;
};

const addItemToSection = async (
    eventId: string,
    sectionId: string,
    item: {
        _id: mongoose.Types.ObjectId;
        rentalPrice?: number;
        quantity?: number;
        costPrice?: number;
        description?: string;
        owner?: 'Propio' | 'Tercero';
        done?: boolean;
    }
) => {
    const updated = await EventDetail.findOneAndUpdate(
        { eventId, 'section._id': new mongoose.Types.ObjectId(sectionId) },
        {
            $push: {
                'section.$.items': {
                    ...item
                }
            }
        }
    );

    return updated ? item : null;
};

const editItemInSection = async (
    eventId: string,
    sectionId: string,
    itemId: string,
    updatedItem: {
        name?: string;
        rentalPrice?: number;
        quantity?: number;
        description?: string;
        costPrice?: number;
        owner?: 'Propio' | 'Tercero';
        done?: boolean;
    }
) => {
    const eventDetail = await EventDetail.findOneAndUpdate(
        {
            eventId,
            'section._id': new mongoose.Types.ObjectId(sectionId),
            'section.items._id': new mongoose.Types.ObjectId(itemId)
        },
        {
            $set: {
                'section.$[sectionElem].items.$[itemElem].name': updatedItem.name,
                'section.$[sectionElem].items.$[itemElem].rentalPrice': updatedItem.rentalPrice,
                'section.$[sectionElem].items.$[itemElem].costPrice': updatedItem.costPrice,
                'section.$[sectionElem].items.$[itemElem].description': updatedItem.description,
                'section.$[sectionElem].items.$[itemElem].quantity': updatedItem.quantity,
                'section.$[sectionElem].items.$[itemElem].owner': updatedItem.owner,
                'section.$[sectionElem].items.$[itemElem].done': updatedItem.done
            }
        },
        {
            arrayFilters: [{ 'sectionElem._id': new mongoose.Types.ObjectId(sectionId) }, { 'itemElem._id': new mongoose.Types.ObjectId(itemId) }],
            new: true
        }
    );

    return eventDetail;
};

const deleteItemFromSection = async (eventId: string, sectionId: string, itemId: string) => {
    const eventDetail = await EventDetail.findOneAndUpdate(
        {
            eventId,
            'section._id': new mongoose.Types.ObjectId(sectionId)
        },
        {
            $pull: {
                'section.$.items': { _id: new mongoose.Types.ObjectId(itemId) }
            }
        },
        { new: true }
    );

    return eventDetail;
};

/** `eventId` acota la búsqueda al evento; sin él se confía solo en el _id de la sección. */
const updateAiuSection = async (sectionId: string, items: unknown[], eventId?: string) => {
    const filter: Record<string, unknown> = { 'section._id': new mongoose.Types.ObjectId(sectionId) };
    if (eventId) filter.eventId = new mongoose.Types.ObjectId(eventId);

    return await EventDetail.findOneAndUpdate(filter, { $set: { 'section.$.items': items } }, { new: true }).lean();
};

const deleteEventDetail = async (eventId: string) => {
    return await EventDetail.deleteMany({ eventId });
};

export { getEventDetailByEventId, addSection, addItemToSection, checkSectionExists, editItemInSection, deleteItemFromSection, editSectionDescription, updateAiuSection, deleteSection, addNewEventDetail, deleteEventDetail };
