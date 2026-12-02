import { Router } from 'express';
import { verifyToken } from '../../middleware/verifyToken';
import { validate } from '../../shared/http/validate';
import { eventIdParams, idParams } from '../../shared/schemas/common.schema';
import {
    aiuSectionBody,
    billBody,
    billingParams,
    ccParams,
    classifyHoursBody,
    customerQuoteBody,
    dashboardQuery,
    dashboardYearQuery,
    editEmployeeServiceBody,
    editHourBody,
    employeeServiceBody,
    eventBody,
    eventEmployeeBody,
    eventStatusBody,
    eventsQuery,
    hourApprovalBody,
    hourBody,
    itemBody,
    itemParams,
    paymentReceiptBody,
    sectionBody,
    sectionDescriptionBody,
    sectionParams
} from './event.schema';
import {
    getEvents,
    addEditEvent,
    getTotalsByEventId,
    getEventById,
    clone,
    newCustomerQuote,
    getCustomerQuotesByEventId,
    deleteQuoteById,
    getQuoteById,
    updateEventStatusById,
    deleteEventById,
    setEventBilling,
    getEventBilling,
    getEmployeeBilling
} from './controller/event.controller';
import { createSection, deleteItem, editSectionDescriptionById, getEventDetail, upsertItem, updateAiuEventSection, deleteSectionFromEvent } from './controller/event-edit.controller';
import { createOrUpdateBill, deleteBillById, getBillsByEvent } from './controller/bills.controller';
import { addNewHour, deleteHourById, editHour, getHoursByEvent, setApprovalHour, getEventsByEmployeeCc, debugClassifyHours } from './controller/hour.controller';
import { getEmployeeServiceById, addNewEmployeeService, deleteEmployeeServiceById, editEmployeeService } from './controller/employee-service.controller';
import { addEventEmployee, getEventEmployees, deleteEventEmployee } from './controller/event-employee.controller';
import { dashboardCards, dashboardMonthlyEvents, dashboardMonthlyUtility, dashboardMonthlyHours } from './controller/dashboard.controller';
import { setPaymentReceipt, removePaymentReceipt } from './controller/payment-receipt.controller';

const eventRouter: Router = Router();

// ---------- Eventos ----------
eventRouter.get('/get-events', verifyToken, validate({ query: eventsQuery }), getEvents);
eventRouter.get('/get-event-by-id/:id', verifyToken, validate({ params: idParams }), getEventById);
eventRouter.post('/add-edit-event', verifyToken, validate({ body: eventBody }), addEditEvent);
eventRouter.delete('/delete-event/:id', verifyToken, validate({ params: idParams }), deleteEventById);
// Público: lo usa la pantalla de evento y el flujo sin login.
eventRouter.post('/event-detail/update-status', validate({ body: eventStatusBody }), updateEventStatusById);
eventRouter.get('/get-totals-by-event/:eventId', validate({ params: eventIdParams }), getTotalsByEventId);
// Escribe: crea un evento nuevo. El GET se mantiene hasta que el cliente desplegado use POST.
eventRouter.post('/clone-event/:eventId', verifyToken, validate({ params: eventIdParams }), clone);
eventRouter.get('/clone-event/:eventId', verifyToken, validate({ params: eventIdParams }), clone);

// ---------- Detalle de cotización (secciones e ítems) ----------
// Público: crea el detalle con las secciones por defecto en la primera lectura (upsert idempotente).
eventRouter.get('/event-detail/:eventId', validate({ params: eventIdParams }), getEventDetail);
eventRouter.post('/event-detail/:eventId/section', verifyToken, validate({ params: eventIdParams, body: sectionBody }), createSection);
eventRouter.post('/event-detail/:eventId/section/:sectionId/item', verifyToken, validate({ params: sectionParams, body: itemBody }), upsertItem);
eventRouter.delete('/event-detail/:eventId/section/:sectionId/item/:itemId', verifyToken, validate({ params: itemParams }), deleteItem);
eventRouter.post('/edit-section', verifyToken, validate({ body: sectionDescriptionBody }), editSectionDescriptionById);
eventRouter.post('/update-aiu-section', verifyToken, validate({ body: aiuSectionBody }), updateAiuEventSection);
eventRouter.delete('/delete-section/:eventId/:sectionId', verifyToken, validate({ params: sectionParams }), deleteSectionFromEvent);

// ---------- Gastos ----------
eventRouter.get('/get-bills/:eventId', verifyToken, validate({ params: eventIdParams }), getBillsByEvent);
eventRouter.post('/add-edit-bill', verifyToken, validate({ body: billBody }), createOrUpdateBill);
eventRouter.delete('/delete-bill/:id', verifyToken, validate({ params: idParams }), deleteBillById);

// ---------- Horas ----------
eventRouter.get('/get-hours-by-event-id/:eventId', verifyToken, validate({ params: eventIdParams }), getHoursByEvent);
// Público: /employee-hours-record (empleados sin login) crea y borra sus horas.
eventRouter.post('/add-hour', validate({ body: hourBody }), addNewHour);
eventRouter.post('/edit-hour', verifyToken, validate({ body: editHourBody }), editHour);
eventRouter.delete('/delete-hour/:id', validate({ params: idParams }), deleteHourById);
eventRouter.patch('/set-hour-approval/:id', verifyToken, validate({ params: idParams, body: hourApprovalBody }), setApprovalHour);
eventRouter.get('/get-employee-events-by-cc/:cc', validate({ params: ccParams }), getEventsByEmployeeCc);
eventRouter.post('/debug-classify-hours', validate({ body: classifyHoursBody }), debugClassifyHours);

// ---------- Dashboard ----------
eventRouter.get('/dashboard/cards', verifyToken, validate({ query: dashboardQuery }), dashboardCards);
eventRouter.get('/dashboard/monthly-events', verifyToken, validate({ query: dashboardYearQuery }), dashboardMonthlyEvents);
eventRouter.get('/dashboard/monthly-utility', verifyToken, validate({ query: dashboardYearQuery }), dashboardMonthlyUtility);
eventRouter.get('/dashboard/monthly-hours', verifyToken, validate({ query: dashboardYearQuery }), dashboardMonthlyHours);

// ---------- Cotizaciones al cliente ----------
eventRouter.post('/customer-quote', verifyToken, validate({ body: customerQuoteBody }), newCustomerQuote);
eventRouter.get('/customer-quotes/:eventId', verifyToken, validate({ params: eventIdParams }), getCustomerQuotesByEventId);
eventRouter.delete('/delete-customer-quote/:id', verifyToken, validate({ params: idParams }), deleteQuoteById);
// Público: link que se entrega al cliente.
eventRouter.get('/get-customer-quote/:id', validate({ params: idParams }), getQuoteById);

// ---------- Servicios de empleados ----------
eventRouter.get('/get-employee-services-by-event-id/:eventId', verifyToken, validate({ params: eventIdParams }), getEmployeeServiceById);
eventRouter.post('/add-employee-service', verifyToken, validate({ body: employeeServiceBody }), addNewEmployeeService);
eventRouter.post('/edit-employee-service', verifyToken, validate({ body: editEmployeeServiceBody }), editEmployeeService);
eventRouter.delete('/delete-employee-service/:id', verifyToken, validate({ params: idParams }), deleteEmployeeServiceById);

// ---------- Personal asignado ----------
eventRouter.get('/get-event-employees/:eventId', verifyToken, validate({ params: eventIdParams }), getEventEmployees);
eventRouter.post('/add-event-employee', verifyToken, validate({ body: eventEmployeeBody }), addEventEmployee);
eventRouter.delete('/delete-event-employee/:id', verifyToken, validate({ params: idParams }), deleteEventEmployee);

// ---------- Liquidación y comprobantes ----------
// Escribe: reemplaza el snapshot. El GET se mantiene hasta que el cliente desplegado use POST.
eventRouter.post('/event-billing/:id', verifyToken, validate({ params: idParams }), setEventBilling);
eventRouter.get('/event-billing/:id', verifyToken, validate({ params: idParams }), setEventBilling);
eventRouter.get('/get-event-billing/:id', verifyToken, validate({ params: idParams }), getEventBilling);
// Público: link del comprobante que se entrega al empleado.
eventRouter.get('/get-employee-billing/:eventId/:employeeId', validate({ params: billingParams }), getEmployeeBilling);
eventRouter.post('/payment-receipt/:eventId/:employeeId', verifyToken, validate({ params: billingParams, body: paymentReceiptBody }), setPaymentReceipt);
eventRouter.delete('/payment-receipt/:eventId/:employeeId', verifyToken, validate({ params: billingParams }), removePaymentReceipt);

export default eventRouter;
