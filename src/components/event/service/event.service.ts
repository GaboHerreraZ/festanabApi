import mongoose, { FilterQuery } from 'mongoose';
import { EventDetail } from '../model/event-detail.model';
import { IEvent, Event } from '../model/event.model';
import { Bill } from '../model/bill.model';
import { Hour } from '../model/hour.model';
import { getEventTransportAllowance } from './hour.service';
import { containsRegex } from '../../../util/escape-regex.util';
import { createBaseService } from '../../../shared/base.service';

const events = createBaseService(Event);

const getAllEvent = async (status?: string, search?: string) => {
    const query: FilterQuery<IEvent> = {};

    if (status) query.status = status;

    if (search) {
        const regex = containsRegex(search);
        query.$or = [{ owner: regex }, { description: regex }];
    }

    return await Event.find(query).sort({ date: -1 }).lean();
};

/**
 * Roll-up vivo (no snapshot) de un evento: alquiler y costo desde los ítems del
 * detalle, gastos desde Bill y costo de horas desde Hour más el auxilio de transporte.
 * Devuelve los totales sin `_id` cuando el evento no existe.
 */
const getTotalsByEvent = async (eventId: string) => {
    const id = new mongoose.Types.ObjectId(eventId);

    const [event, detailTotals, billTotals, eventHours] = await Promise.all([
        events.findById(eventId),
        EventDetail.aggregate<{ totalRentalPrice: number; totalCostPrice: number }>([
            { $match: { eventId: id } },
            { $unwind: '$section' },
            { $unwind: '$section.items' },
            {
                $group: {
                    _id: null,
                    totalRentalPrice: { $sum: '$section.items.rentalPrice' },
                    totalCostPrice: { $sum: '$section.items.costPrice' }
                }
            }
        ]),
        Bill.aggregate<{ totalValue: number }>([{ $match: { eventId: id } }, { $group: { _id: null, totalValue: { $sum: '$value' } } }]),
        Hour.find({ eventId: id }).lean()
    ]);

    const rentalPrice = detailTotals[0]?.totalRentalPrice || 0;
    const costPrice = detailTotals[0]?.totalCostPrice || 0;
    const billValue = billTotals[0]?.totalValue || 0;
    const totalHours = eventHours.reduce((sum, hour) => sum + (hour.total || 0), 0);

    // `total` on an Hour is worked hours only now, so the allowance has to be added
    // back here or the event would under-report what the staff costs and the utility
    // shown on the event detail screen would jump. The hours just read are reused.
    const transportAllowance = await getEventTransportAllowance(eventId, eventHours);

    return {
        ...event,
        totalRentalPrice: rentalPrice,
        totalCostPrice: costPrice,
        totalBillValue: billValue,
        totalHourCost: totalHours + transportAllowance,
        totalTransportAllowance: transportAllowance
    };
};

export { events, getAllEvent, getTotalsByEvent };
