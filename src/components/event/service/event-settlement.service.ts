import mongoose from 'mongoose';
import { events } from './event.service';
import { getEmployeeWithRecords } from './hour.service';
import { replaceEventBilling } from './event-billing.service';
import { addNewEventDetail, getEventDetailByEventId } from './event-detail.service';
import { IEventBilling } from '../model/event-billing.model';
import { IEventDetail } from '../model/event-detail.model';

/**
 * Liquida un evento: recalcula el roll-up por empleado y reemplaza el snapshot de
 * EventBilling en una sola operación. Devuelve el roll-up, o null si el evento no existe.
 */
export const settleEvent = async (eventId: string) => {
    const event = await events.findById(eventId);
    if (!event) return null;

    const billing = await getEmployeeWithRecords(eventId);

    await replaceEventBilling(eventId, { event: { ...event, billing } } as unknown as IEventBilling);

    return billing;
};

type SourceSections = NonNullable<Awaited<ReturnType<typeof getEventDetailByEventId>>>['section'];

/** Copia de las secciones e ítems con ids nuevos y los ítems sin marcar como hechos. */
const cloneSections = (sections: SourceSections) =>
    sections.map((section) => ({
        _id: new mongoose.Types.ObjectId(),
        name: section.name,
        description: section.description,
        type: section.type,
        items: section.items.map((item) => ({
            _id: new mongoose.Types.ObjectId(),
            name: item.name,
            description: item.description,
            quantity: item.quantity,
            rentalPrice: item.rentalPrice ?? 0,
            costPrice: item.costPrice ?? 0,
            done: false,
            disabled: item.disabled,
            owner: item.owner
        }))
    }));

/**
 * Crea un evento nuevo a partir de otro (cabecera marcada como "(CLONE)" y su
 * detalle de cotización copiado). Devuelve el detalle del evento nuevo, o null si
 * el evento origen no existe.
 */
export const cloneEvent = async (eventId: string) => {
    const source = await events.findById(eventId);
    if (!source) return null;

    const created = await events.create({
        description: `${source.description} (CLONE)`,
        owner: `${source.owner} (CLONE)`,
        date: source.date,
        time: source.time,
        location: `${source.location} (CLONE)`,
        nit: source.nit,
        customerId: source.customerId
    });

    const sourceDetail = await getEventDetailByEventId(eventId);

    const clonedDetail = await addNewEventDetail({ eventId: created._id, section: sourceDetail ? cloneSections(sourceDetail.section) : [] } as unknown as IEventDetail);

    return clonedDetail.toObject();
};
