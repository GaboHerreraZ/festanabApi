import { Employee } from '../model/employee.model';
import { createBaseService } from '../../../shared/base.service';

const employees = createBaseService(Employee);

export { employees };
