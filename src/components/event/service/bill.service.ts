import { Bill } from '../model/bill.model';
import { createBaseService } from '../../../shared/base.service';

const bills = createBaseService(Bill);

export { bills };
