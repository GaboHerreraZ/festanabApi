import { ISetting, Setting } from '../model/setting.model';

/**
 * El Setting es un singleton. Un solo upsert atómico lo crea con los defaults del
 * schema si no existe: dos requests simultáneas ya no pueden crear dos documentos.
 */
const getSetting = async () => {
    const now = new Date();
    // timestamps: false — si no, cada lectura escribiría updatedAt. Las fechas van solo en el insert.
    return await Setting.findOneAndUpdate({}, { $setOnInsert: { createdAt: now, updatedAt: now } }, { upsert: true, new: true, setDefaultsOnInsert: true, timestamps: false }).lean();
};

const updateSetting = async (setting: ISetting) => {
    return await Setting.findByIdAndUpdate(setting._id, setting, {
        new: true,
        runValidators: true
    });
};

export { getSetting, updateSetting };
