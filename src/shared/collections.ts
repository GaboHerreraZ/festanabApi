import { Bill } from '../components/event/model/bill.model';
import { EmployeeService } from '../components/event/model/employee-service.model';
import { EventDetail } from '../components/event/model/event-detail.model';
import { EventEmployee } from '../components/event/model/event-employee.model';
import { Event } from '../components/event/model/event.model';
import { Hour } from '../components/event/model/hour.model';

/**
 * Nombres reales de colección para `$lookup` / `$unionWith`. Derivados del modelo
 * para que renombrar uno no deje un pipeline apuntando a una colección que ya no
 * existe (eso no falla: devuelve vacío en silencio).
 */
export const COLL = {
    events: Event.collection.name,
    hours: Hour.collection.name,
    employeeServices: EmployeeService.collection.name,
    eventEmployees: EventEmployee.collection.name,
    eventDetails: EventDetail.collection.name,
    bills: Bill.collection.name
} as const;
