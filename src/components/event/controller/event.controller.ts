import mongoose, { Types } from 'mongoose';
import { addNewEvent, getAllEvent, updateEvent, updateEventStatus, getEventId, getTotalsByEvent, createCustomerQuotes, getAllCustomerQuotes, deleteCustomerQuote, getCustomerQuoteById } from '../service/event.service';
import { IEvent } from '../model/event.model';
import { addNewEventDetail, getEventDetailByEventId } from '../service/event-detail.service';
import { IEventDetail } from '../model/event-detail.model';
import { getEmployeeWithRecords } from '../service/hour.service';
import { replaceEventBilling, getEventBillingById, getEventBillingByEmployee } from '../service/event-billing.service';
import { IEventBilling } from '../model/event-billing.model';
import { deleteEventCascade } from '../service/event-cascade.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { BillingParams, CustomerQuoteBody, EventBody, EventStatusBody, EventsQuery } from '../event.schema';

const getEventById = asyncHandler(async (req, res) => {
    const event = await getEventId(req.params.id);
    if (!event) throw notFound('Evento no encontrado');

    ok(res, event);
});

const getEvents = asyncHandler(async (req, res) => {
    const { status, search } = req.query as EventsQuery;

    ok(res, await getAllEvent(status, search));
});

const deleteEventById = asyncHandler(async (req, res) => {
    const deleted = await deleteEventCascade(req.params.id);
    if (!deleted) throw notFound('Evento no encontrado');

    noContent(res);
});

const addEditEvent = asyncHandler(async (req, res) => {
    const { _id, description, owner, date, time, location, nit, customerId } = req.body as EventBody;

    if (!_id) {
        created(res, await addNewEvent(description, owner, date as Date, time as Date, location, nit, customerId as string));
        return;
    }

    const updated = await updateEvent({ _id, description, owner, date, time, location, nit } as unknown as IEvent);
    if (!updated) throw notFound('Evento no encontrado');

    ok(res, updated);
});

const updateEventStatusById = asyncHandler(async (req, res) => {
    const { _id, status } = req.body as EventStatusBody;

    const updated = await updateEventStatus(_id, status);
    if (!updated) throw notFound('Evento no encontrado');

    ok(res, updated);
});

const getTotalsByEventId = asyncHandler(async (req, res) => {
    const totals = await getTotalsByEvent(req.params.eventId);
    if (!totals._id) throw notFound('Evento no encontrado');

    ok(res, totals);
});

const clone = asyncHandler(async (req, res) => {
    const { eventId } = req.params;

    const eventToClone = await getEventId(eventId);
    if (!eventToClone) throw notFound('Evento no encontrado');

    const newEvent: IEvent = await addNewEvent(eventToClone.description + ' (CLONE)', eventToClone.owner + ' (CLONE)', eventToClone.date, eventToClone.time, eventToClone.location + ' (CLONE)', eventToClone.nit, eventToClone.customerId.toString());

    const eventDetail = await getEventDetailByEventId(eventId);

    const newEventDetail = {
        eventId: newEvent._id as Types.ObjectId,
        section: eventDetail
            ? eventDetail.section.map((section) => ({
                  _id: new mongoose.Types.ObjectId(),
                  name: section.name,
                  description: section.description,
                  type: section.type,
                  items: section.items.map((item) => ({
                      _id: new mongoose.Types.ObjectId(),
                      name: item.name,
                      description: item.description,
                      quantity: item.quantity,
                      rentalPrice: item.rentalPrice ? item.rentalPrice : 0,
                      costPrice: item.costPrice ? item.costPrice : 0,
                      done: false,
                      disabled: item.disabled,
                      owner: item.owner
                  }))
              }))
            : []
    } as IEventDetail;

    const newEventCreated = await addNewEventDetail(newEventDetail);

    created(res, newEventCreated.toObject());
});

const newCustomerQuote = asyncHandler(async (req, res) => {
    const { eventId } = req.body as CustomerQuoteBody;

    const totals = await getTotalsByEvent(eventId);
    if (!totals._id) throw notFound('Evento no encontrado');

    const detail = await getEventDetailByEventId(eventId);

    const { _id, ...rest } = totals;

    const customerQuote = {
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

    const quote = await createCustomerQuotes(customerQuote);

    created(res, { ...customerQuote, _id: quote._id, detail });
});

const getCustomerQuotesByEventId = asyncHandler(async (req, res) => {
    ok(res, await getAllCustomerQuotes(req.params.eventId));
});

const deleteQuoteById = asyncHandler(async (req, res) => {
    const deleted = await deleteCustomerQuote(req.params.id);
    if (!deleted) throw notFound('Cotización no encontrada');

    noContent(res);
});

const getQuoteById = asyncHandler(async (req, res) => {
    const quote = await getCustomerQuoteById(req.params.id);
    if (!quote) throw notFound('Cotización no encontrada');

    ok(res, quote);
});

const setEventBilling = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const event = await getEventId(id);
    if (!event) throw notFound('Evento no encontrado');

    const billing = await getEmployeeWithRecords(id);

    await replaceEventBilling(id, { event: { ...event, billing } } as unknown as IEventBilling);

    created(res, billing);
});

// null cuando el evento aún no se ha liquidado: es un estado válido, no un 404.
const getEventBilling = asyncHandler(async (req, res) => {
    ok(res, await getEventBillingById(req.params.id));
});

const getEmployeeBilling = asyncHandler(async (req, res) => {
    const { eventId, employeeId } = req.params as BillingParams;

    ok(res, await getEventBillingByEmployee(eventId, employeeId));
});

export { getEvents, addEditEvent, getTotalsByEventId, getEventById, clone, newCustomerQuote, getCustomerQuotesByEventId, deleteQuoteById, getQuoteById, updateEventStatusById, deleteEventById, setEventBilling, getEventBilling, getEmployeeBilling };
