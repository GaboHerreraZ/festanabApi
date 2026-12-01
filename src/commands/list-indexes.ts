import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/database';
import { Event } from '../components/event/model/event.model';
import { Hour } from '../components/event/model/hour.model';
import { Bill } from '../components/event/model/bill.model';
import { EmployeeService } from '../components/event/model/employee-service.model';
import { CustomerQuote } from '../components/event/model/customer-quote.model';
import { EventDetail } from '../components/event/model/event-detail.model';
import { EventBilling } from '../components/event/model/event-billing.model';
import { EventEmployee } from '../components/event/model/event-employee.model';
import { PaymentReceipt } from '../components/event/model/payment-receipt.model';
import { Employee } from '../components/employee/model/employee.model';

/**
 * Espera a que Mongoose termine de construir los índices declarados en los
 * modelos y los lista por colección.
 *
 *   npm run list-indexes
 */
const MODELS = [Event, Hour, Bill, EmployeeService, CustomerQuote, EventDetail, EventBilling, EventEmployee, PaymentReceipt, Employee];

const run = async () => {
    await connectDB();

    for (const model of MODELS) {
        await model.init();
        const indexes = await model.collection.indexes();
        const summary = indexes.map((index) => `${JSON.stringify(index.key)}${index.unique ? ' unique' : ''}`).join(', ');
        console.log(`${model.collection.name}: ${summary}`);
    }

    await mongoose.disconnect();
};

run().catch(async (error) => {
    console.error('Fallo:', error);
    await mongoose.disconnect();
    process.exit(1);
});
