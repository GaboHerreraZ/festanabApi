import { IProduct, Product } from '../model/inventory.model';
import { containsRegex } from '../../../util/escape-regex.util';

const getAllInventory = async () => {
    return await Product.find().lean();
};

const addNewItemToInventory = async (name: string, quantity: number, rentalPrice: number, description: string) => {
    const newProduct = new Product({ name, quantity, rentalPrice, description });
    return await newProduct.save();
};

const updateInventoryItem = async (product: IProduct) => {
    return await Product.findByIdAndUpdate(product._id, product, {
        new: true,
        runValidators: true
    });
};

const findProductsByName = async (query: string) => {
    return await Product.find({ name: { $regex: containsRegex(query) } })
        .lean()
        .exec();
};

export { getAllInventory, addNewItemToInventory, updateInventoryItem, findProductsByName };
