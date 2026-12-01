import { getSetting, settings } from '../service/setting.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { SettingBody } from '../setting.schema';

const getAppSetting = asyncHandler(async (_req, res) => {
    ok(res, await getSetting());
});

const updateAppSetting = asyncHandler(async (req, res) => {
    const { _id, ...fields } = req.body as SettingBody;

    const updated = await settings.update(_id, fields);
    if (!updated) throw notFound('Configuración no encontrada');

    ok(res, updated);
});

export { getAppSetting, updateAppSetting };
