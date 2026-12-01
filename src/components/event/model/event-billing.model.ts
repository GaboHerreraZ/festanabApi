import mongoose, { Schema, Document } from 'mongoose';

export interface IHourRecord {
    _id: mongoose.Types.ObjectId;
    date: Date;
    startTime: Date;
    endTime: Date;
    hourPrice: number;
    hrsOrd: number;
    valHrsOrd: number;
    hrsExtDia: number;
    valExtDia: number;
    hrsNoc: number;
    valHrsNoc: number;
    hrsExtNoc: number;
    valExtNoc: number;
    hrsDomDia: number;
    valDomDia: number;
    hrsExtDomDia: number;
    valExtDomDia: number;
    hrsDomNoc: number;
    valDomNoc: number;
    hrsExtDomNoc: number;
    valExtDomNoc: number;
    auxiliaryTrasport: number;
    total: number;
}

export interface IServiceRecord {
    _id: mongoose.Types.ObjectId;
    date: Date;
    total: number;
    servicePrice: number;
    observations: string;
    quantity: number;
    service: string;
    serviceId: mongoose.Types.ObjectId;
    employee: string;
    employeeId: mongoose.Types.ObjectId;

    cc: string;
}

export interface IEmployee {
    _id: mongoose.Types.ObjectId;
    employeeId: mongoose.Types.ObjectId;
    employee: string;
    cc: string;
    grandTotal: number;
    totalServices: number;
    totalHours: number;
    /** Bogota days this event pays the transport allowance for. */
    transportDays: number;
    /** transportDays * the allowance, already included in grandTotal. */
    transportAllowance: number;
    /** Days already carrying the allowance inside a record's total, not paid twice. */
    legacyTransportDays: number;
    services: IServiceRecord[];
    hours: IHourRecord[];
}

export interface IEventBilling extends Document {
    event: {
        _id: mongoose.Types.ObjectId;
        customerId: mongoose.Types.ObjectId;
        owner: string;
        description: string;
        nit: string;
        location: string;
        date: Date;
        time: Date;
        status: string;
        billing: IEmployee[];
    };
}

const HourRecordSchema = new Schema<IHourRecord>({
    _id: mongoose.Types.ObjectId,
    date: Date,
    startTime: Date,
    endTime: Date,
    hourPrice: Number,
    hrsOrd: Number,
    valHrsOrd: Number,
    hrsExtDia: Number,
    valExtDia: Number,
    hrsNoc: Number,
    valHrsNoc: Number,
    hrsExtNoc: Number,
    valExtNoc: Number,
    hrsDomDia: Number,
    valDomDia: Number,
    hrsExtDomDia: Number,
    valExtDomDia: Number,
    hrsDomNoc: Number,
    valDomNoc: Number,
    hrsExtDomNoc: Number,
    valExtDomNoc: Number,
    auxiliaryTrasport: Number,
    total: Number
});

const ServiceRecordSchema = new Schema<IServiceRecord>({
    _id: mongoose.Types.ObjectId,
    date: Date,
    total: Number,
    servicePrice: Number,
    observations: String,
    quantity: Number,
    service: String,
    serviceId: mongoose.Types.ObjectId,
    employee: String,
    employeeId: mongoose.Types.ObjectId,
    cc: String
});

const EmployeeBillingSchema = new Schema<IEmployee>({
    _id: { type: Schema.Types.ObjectId, required: true },
    employeeId: {
        type: Schema.Types.ObjectId,
        required: true,
        ref: 'Employee'
    },
    employee: String,
    cc: String,
    grandTotal: Number,
    totalServices: Number,
    totalHours: Number,
    transportDays: Number,
    transportAllowance: Number,
    legacyTransportDays: Number,
    hours: [HourRecordSchema],
    services: [ServiceRecordSchema]
});

const EventBillingSchema = new Schema<IEventBilling>(
    {
        event: {
            _id: {
                type: Schema.Types.ObjectId,
                required: true,
                ref: 'Event'
            },
            customerId: {
                type: Schema.Types.ObjectId,
                required: true,
                ref: 'Customer'
            },
            owner: { type: String, required: true },
            description: { type: String, required: true },
            nit: { type: String, required: true },
            location: { type: String, required: true },
            // Mismas reglas que Event: fecha y hora son opcionales allí, así que
            // liquidar un evento sin hora no puede fallar aquí.
            date: { type: Date, required: false },
            time: { type: Date, required: false, default: null },
            status: { type: String, required: true },
            billing: [EmployeeBillingSchema]
        }
    },
    // createdAt = momento de la liquidación.
    { timestamps: true }
);

// Un snapshot por evento; setEventBilling lo reemplaza con un upsert atómico.
EventBillingSchema.index({ 'event._id': 1 }, { unique: true });

export const EventBilling = mongoose.model<IEventBilling>('EventBilling', EventBillingSchema);
