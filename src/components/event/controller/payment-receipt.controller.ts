import { deletePaymentReceiptByEmployee, getPaymentReceipt, upsertPaymentReceipt } from '../service/payment-receipt.service';
import { buildReceiptPath, getReceiptPublicUrl, isAllowedReceiptMime, removeReceiptObjects, uploadReceiptObject } from '../service/payment-receipt-storage.service';
import { getEventBillingById } from '../service/event-billing.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { created, noContent } from '../../../shared/http/respond';
import { badRequest, notFound } from '../../../shared/http/http-error';
import { BillingParams, PaymentReceiptBody } from '../event.schema';

const MAX_RECEIPT_BYTES = 3 * 1024 * 1024;

const setPaymentReceipt = asyncHandler(async (req, res) => {
    const { eventId, employeeId } = req.params as BillingParams;
    const { fileName, mimeType, data } = req.body as PaymentReceiptBody;

    if (!isAllowedReceiptMime(mimeType)) throw badRequest('Formato no permitido. Usa JPG, PNG, WEBP o PDF');

    const buffer = Buffer.from(data, 'base64');
    if (!buffer.length) throw badRequest('El archivo está vacío o el contenido es inválido');
    if (buffer.length > MAX_RECEIPT_BYTES) throw badRequest('El archivo supera el límite de 3 MB');

    const billing = await getEventBillingById(eventId);
    const isSettled = (billing?.event?.billing ?? []).some((entry) => String(entry.employeeId) === employeeId);
    if (!isSettled) throw notFound('No existe liquidación para ese empleado en el evento');

    const previous = await getPaymentReceipt(eventId, employeeId);
    const path = buildReceiptPath(eventId, employeeId, mimeType);

    await uploadReceiptObject(path, buffer, mimeType);

    const receipt = await upsertPaymentReceipt(eventId, employeeId, {
        url: getReceiptPublicUrl(path),
        path,
        fileName,
        mimeType,
        size: buffer.length,
        uploadedAt: new Date()
    });

    if (previous?.path && previous.path !== path) {
        try {
            await removeReceiptObjects([previous.path]);
        } catch (error) {
            console.error('No se pudo borrar el comprobante anterior:', error);
        }
    }

    created(res, receipt);
});

const removePaymentReceipt = asyncHandler(async (req, res) => {
    const { eventId, employeeId } = req.params as BillingParams;

    const receipt = await getPaymentReceipt(eventId, employeeId);
    if (!receipt) throw notFound('No existe comprobante para ese empleado');

    await removeReceiptObjects([receipt.path]);
    await deletePaymentReceiptByEmployee(eventId, employeeId);

    noContent(res);
});

export { setPaymentReceipt, removePaymentReceipt };
