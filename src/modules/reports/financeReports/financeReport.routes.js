import { Router } from 'express';
import {
  getIncome,
  getExpense,
  getCash,
  getBank,
  getProfitAndLoss,
} from './financeReport.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  baseReportQuerySchema,
  financeCashBankQuerySchema,
} from '../shared/reports.validation.js';

const router = Router();

router.get(
  '/income',
  setApiContext({
    module: 'REPORTS',
    category: 'FINANCE REPORTS',
    subcategory: 'INCOME REPORT',
    controller: 'financeReportController.getIncome',
    service: 'financeReportService.getIncomeReport',
    operation: 'Generate income and cash/bank collections breakdown report',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getIncome
);

router.get(
  '/expense',
  setApiContext({
    module: 'REPORTS',
    category: 'FINANCE REPORTS',
    subcategory: 'EXPENSE REPORT',
    controller: 'financeReportController.getExpense',
    service: 'financeReportService.getExpenseReport',
    operation: 'Generate supplier purchases, refunds, disbursements, and payroll cost report',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getExpense
);

router.get(
  '/cash',
  setApiContext({
    module: 'REPORTS',
    category: 'FINANCE REPORTS',
    subcategory: 'CASH REPORT',
    controller: 'financeReportController.getCash',
    service: 'financeReportService.getCashReport',
    operation: 'Generate POS cash register sessions and cash inflow/outflow ledger report',
  }),
  verifyToken,
  validate(financeCashBankQuerySchema, 'query'),
  getCash
);

router.get(
  '/bank',
  setApiContext({
    module: 'REPORTS',
    category: 'FINANCE REPORTS',
    subcategory: 'BANK REPORT',
    controller: 'financeReportController.getBank',
    service: 'financeReportService.getBankReport',
    operation: 'Generate company bank account balances and UPI/card/transfer transaction report',
  }),
  verifyToken,
  validate(financeCashBankQuerySchema, 'query'),
  getBank
);

router.get(
  '/pl',
  setApiContext({
    module: 'REPORTS',
    category: 'FINANCE REPORTS',
    subcategory: 'PROFIT AND LOSS REPORT',
    controller: 'financeReportController.getProfitAndLoss',
    service: 'financeReportService.getProfitAndLossReport',
    operation: 'Generate retail ERP Profit and Loss statement (Revenue, COGS, Gross/Net Profit)',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getProfitAndLoss
);

export default router;
