import { Router } from 'express';
import salesAnalyticsRoutes from './salesAnalytics/salesAnalytics.routes.js';
import productAnalyticsRoutes from './productAnalytics/productAnalytics.routes.js';
import inventoryAnalyticsRoutes from './inventoryAnalytics/inventoryAnalytics.routes.js';
import customerAnalyticsRoutes from './customerAnalytics/customerAnalytics.routes.js';
import supplierAnalyticsRoutes from './supplierAnalytics/supplierAnalytics.routes.js';
import profitAnalyticsRoutes from './profitAnalytics/profitAnalytics.routes.js';
import * as salesService from './salesAnalytics/salesAnalytics.service.js';
import * as productService from './productAnalytics/productAnalytics.service.js';
import * as inventoryService from './inventoryAnalytics/inventoryAnalytics.service.js';
import * as customerService from './customerAnalytics/customerAnalytics.service.js';
import * as supplierService from './supplierAnalytics/supplierAnalytics.service.js';
import * as profitService from './profitAnalytics/profitAnalytics.service.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validation.middleware.js';
import { setApiContext } from '../../middlewares/apiLogger.middleware.js';
import { sendSuccess } from '../../shared/utils/response.js';
import { ANALYSIS_CATALOG } from './shared/analysis.types.js';
import { baseAnalysisQuerySchema } from './shared/analysis.validation.js';

const router = Router();

router.get(
  '/catalog',
  setApiContext({
    module: 'ANALYSIS',
    category: 'ANALYTICS HUB',
    subcategory: 'ANALYTICS CATALOG',
    controller: 'analysisController.getCatalog',
    service: 'analysisService.getCatalog',
    operation: 'List all 6 analytics sections and their endpoints',
  }),
  verifyToken,
  (req, res) => sendSuccess(res, ANALYSIS_CATALOG, 'Analytics catalog fetched successfully')
);

router.get(
  '/overview',
  setApiContext({
    module: 'ANALYSIS',
    category: 'ANALYTICS HUB',
    subcategory: 'EXECUTIVE ANALYTICS SNAPSHOT',
    controller: 'analysisController.getOverview',
    service: 'analysisService.getExecutiveOverview',
    operation: 'Fetch executive KPI snapshot across Sales, Products, Inventory, Customers, Suppliers, and Profit',
  }),
  verifyToken,
  validate(baseAnalysisQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const [sales, products, inventory, customers, suppliers, profit] = await Promise.all([
        salesService.getSalesAnalyticsOverview(req.query, req.user),
        productService.getProductAnalyticsOverview(req.query, req.user),
        inventoryService.getInventoryAnalyticsOverview(req.query, req.user),
        customerService.getCustomerAnalyticsOverview(req.query, req.user),
        supplierService.getSupplierAnalyticsOverview(req.query, req.user),
        profitService.getProfitAnalyticsOverview(req.query, req.user),
      ]);
      return sendSuccess(
        res,
        {
          period: sales.period,
          sales: sales.kpis,
          products: products.kpis,
          inventory: inventory.kpis,
          customers: customers.kpis,
          suppliers: suppliers.kpis,
          profit: profit.kpis,
        },
        'Executive analytics snapshot fetched successfully'
      );
    } catch (error) {
      return next(error);
    }
  }
);

router.use('/sales', salesAnalyticsRoutes);
router.use('/products', productAnalyticsRoutes);
router.use('/inventory', inventoryAnalyticsRoutes);
router.use('/customers', customerAnalyticsRoutes);
router.use('/suppliers', supplierAnalyticsRoutes);
router.use('/profit', profitAnalyticsRoutes);

export {
  salesAnalyticsRoutes,
  productAnalyticsRoutes,
  inventoryAnalyticsRoutes,
  customerAnalyticsRoutes,
  supplierAnalyticsRoutes,
  profitAnalyticsRoutes,
};

export default router;
