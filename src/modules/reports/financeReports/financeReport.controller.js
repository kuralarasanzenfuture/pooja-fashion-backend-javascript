import * as service from './financeReport.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getIncome = async (req, res, next) => {
  try {
    const result = await service.getIncomeReport(req.query, req.user);
    return sendSuccess(res, result, 'Income report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getExpense = async (req, res, next) => {
  try {
    const result = await service.getExpenseReport(req.query, req.user);
    return sendSuccess(res, result, 'Expense report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getCash = async (req, res, next) => {
  try {
    const result = await service.getCashReport(req.query, req.user);
    return sendSuccess(res, result, 'Cash report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getBank = async (req, res, next) => {
  try {
    const result = await service.getBankReport(req.query, req.user);
    return sendSuccess(res, result, 'Bank report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getProfitAndLoss = async (req, res, next) => {
  try {
    const result = await service.getProfitAndLossReport(req.query, req.user);
    return sendSuccess(res, result, 'Profit and loss report generated successfully');
  } catch (error) {
    return next(error);
  }
};
