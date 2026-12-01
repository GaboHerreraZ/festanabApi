import mongoose, { ClientSession } from 'mongoose';
import { Event } from '../model/event.model';
import { Hour } from '../model/hour.model';
import { EventDetail } from '../model/event-detail.model';
import { CustomerQuote } from '../model/customer-quote.model';
import { EmployeeService } from '../model/employee-service.model';
import { EventEmployee } from '../model/event-employee.model';
import { PaymentReceipt } from '../model/payment-receipt.model';
import { EventBilling } from '../model/event-billing.model';
import { removeReceiptObjects } from './payment-receipt-storage.service';

/**
 * Colecciones hijas que cuelgan de `eventId`. Toda colección nueva keyed por
 * evento se registra aquí y el borrado en cascada la recoge sola.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const EVENT_CHILD_MODELS: mongoose.Model<any>[] = [Hour, EventDetail, CustomerQuote, EmployeeService, EventEmployee, PaymentReceipt];

const isTransactionUnsupported = (error: unknown) => error instanceof Error && /Transaction numbers are only allowed|replica set|transactions? (is|are) not supported/i.test(error.message);

/** Borra el evento y todo lo que cuelga de él. Devuelve el evento borrado o null si no existía. */
const deleteEventDocuments = async (eventId: string, session?: ClientSession) => {
    const deleted = await Event.findByIdAndDelete(eventId, { session });
    if (!deleted) return null;

    // En secuencia: una sesión de Mongo no admite operaciones concurrentes.
    for (const model of EVENT_CHILD_MODELS) {
        await model.deleteMany({ eventId }, { session });
    }
    await EventBilling.deleteMany({ 'event._id': eventId }, { session });

    return deleted;
};

/**
 * Borrado en cascada de un evento dentro de una transacción. Si el servidor no
 * soporta transacciones (Mongo standalone en local) se hace en orden, sin ellas.
 * Los archivos de comprobantes en Storage se borran al final, best effort: ya no
 * hay documento que los referencie y un fallo ahí no debe deshacer el borrado.
 */
const deleteEventCascade = async (eventId: string) => {
    // Las rutas en Storage se leen antes: tras borrar los documentos ya no hay dónde consultarlas.
    const receipts = await PaymentReceipt.find({ eventId }).select('path').lean();

    let deleted: Awaited<ReturnType<typeof deleteEventDocuments>> = null;
    const session = await mongoose.startSession();

    try {
        await session.withTransaction(async () => {
            deleted = await deleteEventDocuments(eventId, session);
        });
    } catch (error) {
        if (!isTransactionUnsupported(error)) throw error;
        deleted = await deleteEventDocuments(eventId);
    } finally {
        await session.endSession();
    }

    if (!deleted) return null;

    if (receipts.length) {
        try {
            await removeReceiptObjects(receipts.map((receipt) => receipt.path));
        } catch (error) {
            console.error('No se pudieron borrar los comprobantes en Storage:', error);
        }
    }

    return deleted;
};

export { deleteEventCascade, EVENT_CHILD_MODELS };
