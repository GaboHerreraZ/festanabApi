import mongoose, { Schema, Document } from 'mongoose';

export interface IHour extends Document {
    eventId: mongoose.Types.ObjectId;
    employeeId: mongoose.Types.ObjectId;
    employee: string;
    cc: string;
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

    approved: boolean;
    approvedBy: string | null;
    approvedAt: Date | null;
    observations: string | null;
}

const hourSchema: Schema = new Schema(
    {
        employeeId: {
            type: mongoose.Types.ObjectId,
            required: true,
            ref: 'Employee'
        },
        eventId: { type: mongoose.Types.ObjectId, required: true, ref: 'Event' },
        employee: { type: String, required: true },
        cc: { type: String, required: true },
        date: { type: Date, required: true },
        startTime: { type: Date, required: true },
        endTime: { type: Date, required: false, default: null },
        hourPrice: { type: Number, required: true },

        hrsOrd: { type: Number, default: 0 },
        valHrsOrd: { type: Number, default: 0 },

        hrsExtDia: { type: Number, default: 0 },
        valExtDia: { type: Number, default: 0 },

        hrsNoc: { type: Number, default: 0 },
        valHrsNoc: { type: Number, default: 0 },

        hrsExtNoc: { type: Number, default: 0 },
        valExtNoc: { type: Number, default: 0 },

        hrsDomDia: { type: Number, default: 0 },
        valDomDia: { type: Number, default: 0 },

        hrsExtDomDia: { type: Number, default: 0 },
        valExtDomDia: { type: Number, default: 0 },

        hrsDomNoc: { type: Number, default: 0 },
        valDomNoc: { type: Number, default: 0 },

        hrsExtDomNoc: { type: Number, default: 0 },
        valExtDomNoc: { type: Number, default: 0 },
        auxiliaryTrasport: { type: Number, default: 0 },

        total: { type: Number, default: 0 },

        approved: { type: Boolean, default: false },
        approvedBy: { type: String, default: null },
        approvedAt: { type: Date, default: null },
        observations: { type: String, default: null }
    },
    { timestamps: true }
);

// Lecturas por evento y por (evento, empleado): roll-ups, solapamiento, borrados.
hourSchema.index({ eventId: 1, employeeId: 1 });
// Auxilio de transporte: registros de un empleado que solapan un rango de días, en cualquier evento.
hourSchema.index({ employeeId: 1, startTime: 1 });
// Dashboard: agregaciones por rango de fecha.
hourSchema.index({ date: 1 });

export const Hour = mongoose.model<IHour>('Hour', hourSchema);
