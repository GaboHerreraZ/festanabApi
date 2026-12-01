import mongoose from 'mongoose';
import { CustomerQuote } from '../model/customer-quote.model';
import { createBaseService } from '../../../shared/base.service';
import { getTotalsByEvent } from './event.service';
import { getEventDetailByEventId } from './event-detail.service';

const quotes = createBaseService(CustomerQuote);

/**
 * Snapshot inmutable de la cotización: totales del momento + el detalle completo.
 * `utility` es lo que queda del alquiler tras horas (con auxilio) y gastos.
 * Devuelve null si el evento no existe.
 */
export const createQuoteSnapshot = async (eventId: string) => {
    const totals = await getTotalsByEvent(eventId);
    if (!totals._id) return null;

    const detail = await getEventDetailByEventId(eventId);

    const { _id: _eventId, ...rest } = totals;

    const snapshot = {
        ...rest,
        utility: rest.totalRentalPrice - rest.totalHourCost - rest.totalBillValue,
        _id: new mongoose.Types.ObjectId(),
        eventId: new mongoose.Types.ObjectId(eventId),
        detail: {
            eventId: detail.eventId,
            section: detail.section
        },
        createdAt: new Date()
    };

    const saved = await quotes.create(snapshot);

    return { ...snapshot, _id: saved._id, detail };
};

/** Lista de un evento, más reciente primero. El `detail` embebido es el grueso del documento y la lista no lo muestra. */
export const getQuotesByEvent = async (eventId: string) => {
    return await CustomerQuote.find({ eventId }).select('-detail').sort({ createdAt: -1 }).lean();
};

export const getQuoteById = (quoteId: string) => quotes.findById(quoteId);

export const deleteQuote = (quoteId: string) => quotes.remove(quoteId);
