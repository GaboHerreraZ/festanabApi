import { events, getAllEvent, getTotalsByEvent } from '../service/event.service';
import { cloneEvent, settleEvent } from '../service/event-settlement.service';
import { createQuoteSnapshot, deleteQuote, getQuoteById as findQuoteById, getQuotesByEvent } from '../service/customer-quote.service';
import { getEventBillingById, getEventBillingByEmployee } from '../service/event-billing.service';
import { deleteEventCascade } from '../service/event-cascade.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent, ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { BillingParams, CustomerQuoteBody, EventBody, EventStatusBody, EventsQuery } from '../event.schema';

const EVENT_NOT_FOUND = 'Evento no encontrado';

// ---------- Eventos ----------

const getEvents = asyncHandler(async (req, res) => {
    const { status, search } = req.query as EventsQuery;

    ok(res, await getAllEvent(status, search));
});

const getEventById = asyncHandler(async (req, res) => {
    const event = await events.findById(req.params.id);
    if (!event) throw notFound(EVENT_NOT_FOUND);

    ok(res, event);
});

const addEditEvent = asyncHandler(async (req, res) => {
    const { _id, customerId, ...fields } = req.body as EventBody;

    if (!_id) {
        created(res, await events.create({ ...fields, customerId }));
        return;
    }

    // customerId no se cambia al editar; el estado solo cambia por update-status.
    const updated = await events.update(_id, fields);
    if (!updated) throw notFound(EVENT_NOT_FOUND);

    ok(res, updated);
});

const updateEventStatusById = asyncHandler(async (req, res) => {
    const { _id, status } = req.body as EventStatusBody;

    const updated = await events.update(_id, { status });
    if (!updated) throw notFound(EVENT_NOT_FOUND);

    ok(res, updated);
});

const deleteEventById = asyncHandler(async (req, res) => {
    const deleted = await deleteEventCascade(req.params.id);
    if (!deleted) throw notFound(EVENT_NOT_FOUND);

    noContent(res);
});

const getTotalsByEventId = asyncHandler(async (req, res) => {
    const totals = await getTotalsByEvent(req.params.eventId);
    if (!totals._id) throw notFound(EVENT_NOT_FOUND);

    ok(res, totals);
});

const clone = asyncHandler(async (req, res) => {
    const cloned = await cloneEvent(req.params.eventId);
    if (!cloned) throw notFound(EVENT_NOT_FOUND);

    created(res, cloned);
});

// ---------- Cotizaciones al cliente ----------

const newCustomerQuote = asyncHandler(async (req, res) => {
    const { eventId } = req.body as CustomerQuoteBody;

    const snapshot = await createQuoteSnapshot(eventId);
    if (!snapshot) throw notFound(EVENT_NOT_FOUND);

    created(res, snapshot);
});

const getCustomerQuotesByEventId = asyncHandler(async (req, res) => {
    ok(res, await getQuotesByEvent(req.params.eventId));
});

const deleteQuoteById = asyncHandler(async (req, res) => {
    const deleted = await deleteQuote(req.params.id);
    if (!deleted) throw notFound('Cotización no encontrada');

    noContent(res);
});

const getQuoteById = asyncHandler(async (req, res) => {
    const quote = await findQuoteById(req.params.id);
    if (!quote) throw notFound('Cotización no encontrada');

    ok(res, quote);
});

// ---------- Liquidación ----------

const setEventBilling = asyncHandler(async (req, res) => {
    const billing = await settleEvent(req.params.id);
    if (!billing) throw notFound(EVENT_NOT_FOUND);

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
