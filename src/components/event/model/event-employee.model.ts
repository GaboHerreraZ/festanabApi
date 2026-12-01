import mongoose, { Schema, Document } from 'mongoose';

export interface IEventEmployee extends Document {
    eventId: mongoose.Types.ObjectId;
    employeeId: mongoose.Types.ObjectId;
    assignedAt: Date;
}

const EventEmployeeSchema: Schema<IEventEmployee> = new Schema(
    {
        eventId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            ref: 'Event'
        },
        employeeId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            ref: 'Employee'
        },
        assignedAt: { type: Date, default: Date.now }
    },
    { timestamps: true }
);

// Un empleado se asigna una sola vez por evento.
EventEmployeeSchema.index({ eventId: 1, employeeId: 1 }, { unique: true });
// get-employee-events-by-cc hace $lookup desde Employee por employeeId.
EventEmployeeSchema.index({ employeeId: 1 });

export const EventEmployee = mongoose.model<IEventEmployee>('EventEmployee', EventEmployeeSchema);
