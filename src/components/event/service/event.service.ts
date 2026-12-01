import mongoose from 'mongoose';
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
    const query: any = {};

    if (status) query.status = status;

    if (search) {
        const regex = containsRegex(search);
        query.$or = [{ owner: regex }, { description: regex }];
    }

    return await Event.find(query).sort({ date: -1 });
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
    const event = await Event.findById(eventId).lean();

    const detailTotals = await EventDetail.aggregate([
        { $match: { eventId: new mongoose.Types.ObjectId(eventId) } },
        { $unwind: '$section' },
        { $unwind: '$section.items' },
        {
            $group: {
                _id: null,
                totalRentalPrice: { $sum: '$section.items.rentalPrice' },
                totalCostPrice: { $sum: '$section.items.costPrice' }
            }
        }
    ]);

    const rentalPrice = detailTotals[0]?.totalRentalPrice || 0;
    const costPrice = detailTotals[0]?.totalCostPrice || 0;

    const billTotals = await Bill.aggregate([
        { $match: { eventId: new mongoose.Types.ObjectId(eventId) } },
        {
            $group: {
                _id: null,
                totalValue: { $sum: '$value' }
            }
        }
    ]);

    const billValue = billTotals[0]?.totalValue || 0;

    const hourTotals = await Hour.aggregate([
        { $match: { eventId: new mongoose.Types.ObjectId(eventId) } },
        {
            $group: {
                _id: null,
                totalHoursValue: { $sum: '$total' }
            }
        }
    ]);

    const totalHours = hourTotals[0]?.totalHoursValue || 0;

    // `total` on an Hour is worked hours only now, so the allowance has to be added
    // back here or the event would under-report what the staff costs and the utility
    // shown on the event detail screen would jump.
    const transportAllowance = await getEventTransportAllowance(eventId);

    return {
        ...event,
        totalRentalPrice: rentalPrice,
        totalCostPrice: costPrice,
        totalBillValue: billValue,
        totalHourCost: totalHours + transportAllowance,
        totalTransportAllowance: transportAllowance
    };
};

const createCustomerQuotes = async (data: any) => {
    const newEventTotals = new CustomerQuote(data);
    return await newEventTotals.save();
};

const getAllCustomerQuotes = async (eventId: string) => {
    return await CustomerQuote.find({ eventId }).sort({ createdAt: -1 });
};

const deleteCustomerQuote = async (quoteId: string) => {
    return await CustomerQuote.findByIdAndDelete(quoteId);
};

const getCustomerQuoteById = async (quoteId: string) => {
    return await CustomerQuote.findById(quoteId);
};

const deleteCustomerQuoteByEventId = async (eventId: string) => {
    return await CustomerQuote.deleteMany({ eventId });
};

export { getAllEvent, addNewEvent, updateEvent, updateEventStatus, getTotalsByEvent, getEventId, createCustomerQuotes, getAllCustomerQuotes, deleteCustomerQuote, getCustomerQuoteById, deleteEvent, deleteCustomerQuoteByEventId };
