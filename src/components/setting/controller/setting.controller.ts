import { getSetting, updateSetting } from '../service/setting.service';
import { ISetting } from '../model/setting.model';
import { asyncHandler } from '../../../shared/http/async-handler';
import { ok } from '../../../shared/http/respond';
import { notFound } from '../../../shared/http/http-error';
import { SettingBody } from '../setting.schema';

const getAppSetting = asyncHandler(async (_req, res) => {
    ok(res, await getSetting());
});

const updateAppSetting = asyncHandler(async (req, res) => {
    const updated = await updateSetting(req.body as SettingBody as unknown as ISetting);
    if (!updated) throw notFound('Configuración no encontrada');

    ok(res, updated);
});

export { getAppSetting, updateAppSetting };
