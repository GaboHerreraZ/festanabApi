import { z } from 'zod';
import { money, objectId } from '../../shared/schemas/common.schema';

/** Los recargos son porcentajes (25 = +25%). Solo estos campos pueden cambiar. */
export const settingBody = z.object({
    _id: objectId,
    daytimeOvertimeHour: money.optional(),
    regularNighttimeHour: money.optional(),
    nighttimeOvertimeHour: money.optional(),
    sundayAndHolidayHour: money.optional(),
    daytimeOvertimeSundayHoliday: money.optional(),
    nighttimeOvertimeSundayHoliday: money.optional(),
    nightWorkSundayHoliday: money.optional(),
    auxiliaryTrasport: money.optional()
});

export type SettingBody = z.infer<typeof settingBody>;
