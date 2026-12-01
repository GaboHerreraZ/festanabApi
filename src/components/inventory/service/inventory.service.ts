import { Product } from '../model/inventory.model';
import { containsRegex } from '../../../util/escape-regex.util';
import { createBaseService } from '../../../shared/base.service';

const products = createBaseService(Product);

const findProductsByName = async (query: string) => {
    return await Product.find({ name: { $regex: containsRegex(query) } }).lean();
};

export { products, findProductsByName };
