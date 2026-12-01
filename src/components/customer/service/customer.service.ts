import { Customer } from '../model/customer.model';
import { containsRegex } from '../../../util/escape-regex.util';
import { createBaseService } from '../../../shared/base.service';

const customers = createBaseService(Customer);

const findCustomerByName = async (query: string) => {
    return await Customer.find({ name: { $regex: containsRegex(query) } }).lean();
};

export { customers, findCustomerByName };
