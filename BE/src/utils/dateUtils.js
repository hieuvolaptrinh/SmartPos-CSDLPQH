/**
 * Date utility functions using date-fns for accurate date calculations
 */
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  subDays,
  subMonths,
  parseISO,
  isValid,
} from "date-fns";

/**
 * Period types supported by the system
 */
export const PERIOD_TYPES = {
  TODAY: "today",
  YESTERDAY: "yesterday",
  WEEK: "week",
  MONTH: "month",
  LAST_MONTH: "last_month",
  THREE_MONTHS: "3month",
  SIX_MONTHS: "6month",
  YEAR: "year",
  CUSTOM: "custom",
};

/**
 * Get date range for predefined periods
 * @param {string} period - Period type: 'today', 'yesterday', 'week', 'month', 'last_month', '3month', '6month', 'year'
 * @returns {{ startDate: Date, endDate: Date }}
 */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Shift a UTC Date into a synthetic UTC-aligned Vietnam wall-clock Date so
 * UTC calendar arithmetic (day/week/month/year boundaries) matches Asia/Ho_Chi_Minh
 * regardless of the host OS / Docker container timezone.
 */
const toVNWall = (date) => new Date(date.getTime() + VN_OFFSET_MS);
const fromVNWall = (wallDate) => new Date(wallDate.getTime() - VN_OFFSET_MS);

const vnStartOfDay = (date) => {
  const w = toVNWall(date);
  return fromVNWall(new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), 0, 0, 0, 0)));
};

const vnEndOfDay = (date) => {
  const w = toVNWall(date);
  return fromVNWall(new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), 23, 59, 59, 999)));
};

const vnStartOfMonth = (date, monthOffset = 0) => {
  const w = toVNWall(date);
  return fromVNWall(new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth() + monthOffset, 1, 0, 0, 0, 0)));
};

const vnEndOfMonth = (date, monthOffset = 0) => {
  const w = toVNWall(date);
  return fromVNWall(new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth() + monthOffset + 1, 0, 23, 59, 59, 999)));
};

const vnStartOfWeek = (date) => {
  const w = toVNWall(date);
  const day = w.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return fromVNWall(new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate() + diffToMonday, 0, 0, 0, 0)));
};

const vnEndOfWeek = (date) => {
  const start = toVNWall(vnStartOfWeek(date));
  return fromVNWall(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 6, 23, 59, 59, 999)));
};

const vnStartOfYear = (date) => {
  const w = toVNWall(date);
  return fromVNWall(new Date(Date.UTC(w.getUTCFullYear(), 0, 1, 0, 0, 0, 0)));
};

const vnEndOfYear = (date) => {
  const w = toVNWall(date);
  return fromVNWall(new Date(Date.UTC(w.getUTCFullYear(), 11, 31, 23, 59, 59, 999)));
};

export const getDateRange = (period, now = new Date()) => {
  switch (period) {
    case PERIOD_TYPES.TODAY:
      return {
        startDate: vnStartOfDay(now),
        endDate: vnEndOfDay(now),
      };

    case PERIOD_TYPES.YESTERDAY: {
      const yesterday = subDays(now, 1);
      return {
        startDate: vnStartOfDay(yesterday),
        endDate: vnEndOfDay(yesterday),
      };
    }

    case PERIOD_TYPES.WEEK:
      // Week starts on Monday
      return {
        startDate: vnStartOfWeek(now),
        endDate: vnEndOfWeek(now),
      };

    case PERIOD_TYPES.MONTH:
      return {
        startDate: vnStartOfMonth(now, 0),
        endDate: vnEndOfMonth(now, 0),
      };

    case PERIOD_TYPES.LAST_MONTH:
      return {
        startDate: vnStartOfMonth(now, -1),
        endDate: vnEndOfMonth(now, -1),
      };

    case PERIOD_TYPES.THREE_MONTHS:
      return {
        startDate: vnStartOfMonth(now, -2),
        endDate: vnEndOfMonth(now, 0),
      };

    case PERIOD_TYPES.SIX_MONTHS:
      return {
        startDate: vnStartOfMonth(now, -5),
        endDate: vnEndOfMonth(now, 0),
      };

    case PERIOD_TYPES.YEAR:
      return {
        startDate: vnStartOfYear(now),
        endDate: vnEndOfYear(now),
      };

    default:
      // Default to current month
      return {
        startDate: vnStartOfMonth(now, 0),
        endDate: vnEndOfMonth(now, 0),
      };
  }
};

/**
 * Get date range from custom start/end date strings (Vietnam UTC+7 boundaries)
 * @param {string} startDateStr - Start date in ISO format (YYYY-MM-DD)
 * @param {string} endDateStr - End date in ISO format (YYYY-MM-DD)
 * @returns {{ startDate: Date, endDate: Date } | null}
 */
export const getCustomDateRange = (startDateStr, endDateStr) => {
  const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;
  const startDate = dateOnlyPattern.test(String(startDateStr))
    ? new Date(`${startDateStr}T00:00:00.000+07:00`)
    : parseISO(startDateStr);
  const endDate = dateOnlyPattern.test(String(endDateStr))
    ? new Date(`${endDateStr}T23:59:59.999+07:00`)
    : parseISO(endDateStr);

  if (!isValid(startDate) || !isValid(endDate)) {
    return null;
  }

  return {
    startDate: dateOnlyPattern.test(String(startDateStr)) ? startDate : vnStartOfDay(startDate),
    endDate: dateOnlyPattern.test(String(endDateStr)) ? endDate : vnEndOfDay(endDate),
  };
};

/**
 * Build MongoDB date filter from period or custom dates
 * @param {Object} options
 * @param {string} [options.period] - Predefined period
 * @param {string} [options.startDate] - Custom start date (ISO format)
 * @param {string} [options.endDate] - Custom end date (ISO format)
 * @param {string} [options.field] - Field name to filter (default: 'createdAt')
 * @returns {Object | null} MongoDB query object or null if no filter
 */
export const buildDateFilter = ({ period, startDate, endDate, field = "createdAt" }) => {
  let dateRange = null;

  // Priority: custom dates > period
  if (startDate && endDate) {
    dateRange = getCustomDateRange(startDate, endDate);
  } else if (period) {
    dateRange = getDateRange(period);
  }

  if (!dateRange) {
    return null;
  }

  return {
    [field]: {
      $gte: dateRange.startDate,
      $lte: dateRange.endDate,
    },
  };
};
