import { getCards, getMonthlyEvents, getMonthlyUtility, getMonthlyHours } from '../service/dashboard.service';
import { asyncHandler } from '../../../shared/http/async-handler';
import { ok } from '../../../shared/http/respond';
import { DashboardQuery, DashboardYearQuery } from '../event.schema';

const currentYear = () => new Date().getFullYear();

const dashboardCards = asyncHandler(async (req, res) => {
    const { year, month } = req.query as DashboardQuery;

    ok(res, await getCards(year ?? currentYear(), month ?? new Date().getMonth()));
});

const dashboardMonthlyEvents = asyncHandler(async (req, res) => {
    const { year } = req.query as DashboardYearQuery;

    ok(res, await getMonthlyEvents(year ?? currentYear()));
});

const dashboardMonthlyUtility = asyncHandler(async (req, res) => {
    const { year } = req.query as DashboardYearQuery;

    ok(res, await getMonthlyUtility(year ?? currentYear()));
});

const dashboardMonthlyHours = asyncHandler(async (req, res) => {
    const { year } = req.query as DashboardYearQuery;

    ok(res, await getMonthlyHours(year ?? currentYear()));
});

export { dashboardCards, dashboardMonthlyEvents, dashboardMonthlyUtility, dashboardMonthlyHours };
