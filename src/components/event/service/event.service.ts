import mongoose, { FilterQuery } from 'mongoose';
import { EventDetail } from '../model/event-detail.model';
import { IEvent, Event } from '../model/event.model';
import { Bill } from '../model/bill.model';
import { Hour } from '../model/hour.model';
import { CustomerQuote } from '../model/customer-quote.model';
import { getEventTransportAllowance } from './hour.service';
import { containsRegex } from '../../../util/escape-regex.util';

const getEventId = async (eventId: string) => {
    return await Event.findById(eventId).lean();
};

const getAllEvent = async (status?: string, search?: string) => {
    const query: FilterQuery<IEvent> = {};

    if (status) query.status = status;

    if (search) {
        const regex = containsRegex(search);
        query.$or = [{ owner: regex }, { description: regex }];
    }

    return await Event.find(query).sort({ date: -1 }).lean();
};

const deleteEvent = async (eventId: string) => {
    return await Event.findByIdAndDelete(eventId);
};

const addNewEvent = async (description: string, owner: string, date: Date, time: Date, location: string, nit: string, customerId: string) => {
    const newEvent = new Event({
        description,
        owner,
        date,
        time,
        location,
        nit,
        customerId
    });
    return await newEvent.save();
};

const updateEvent = async (event: IEvent) => {
    return await Event.findByIdAndUpdate(event._id, event, {
        new: true,
        runValidators: true
    });
};

const updateEventStatus = async (eventId: string, status: string) => {
    return await Event.findByIdAndUpdate(
        eventId,
        { status },
        {
            new: true,
            runValidators: true
        }
    );
};

const getTotalsByEvent = async (eventId: string) => {
    const id = new mongoose.Types.ObjectId(eventId);

    const [event, detailTotals, billTotals, eventHours] = await Promise.all([
        Event.findById(eventId).lean(),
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

const createCustomerQuotes = async (data: Record<string, unknown>) => {
    const newEventTotals = new CustomerQuote(data);
    return await newEventTotals.save();
};

/** List view: the embedded EventDetail snapshot is the bulk of each document and the list never shows it. */
const getAllCustomerQuotes = async (eventId: string) => {
    return await CustomerQuote.find({ eventId }).select('-detail').sort({ createdAt: -1 }).lean();
};

const deleteCustomerQuote = async (quoteId: string) => {
    return await CustomerQuote.findByIdAndDelete(quoteId);
};

const getCustomerQuoteById = async (quoteId: string) => {
    return await CustomerQuote.findById(quoteId).lean();
};

const deleteCustomerQuoteByEventId = async (eventId: string) => {
    return await CustomerQuote.deleteMany({ eventId });
};

export { getAllEvent, addNewEvent, updateEvent, updateEventStatus, getTotalsByEvent, getEventId, createCustomerQuotes, getAllCustomerQuotes, deleteCustomerQuote, getCustomerQuoteById, deleteEvent, deleteCustomerQuoteByEventId };
