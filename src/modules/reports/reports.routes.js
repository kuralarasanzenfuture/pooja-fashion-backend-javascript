import { Router } from 'express';
import salesReportRoutes from './salesReports/salesReport.routes.js';
import purchaseReportRoutes from './purchaseReports/purchaseReport.routes.js';
import inventoryReportRoutes from './inventoryReports/inventoryReport.routes.js';
import customerReportRoutes from './customerReports/customerReport.routes.js';
import supplierReportRoutes from './supplierReports/supplierReport.routes.js';
import financeReportRoutes from './financeReports/financeReport.routes.js';
import taxReportRoutes from './taxReports/taxReport.routes.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { setApiContext } from '../../middlewares/apiLogger.middleware.js';
import { sendSuccess } from '../../shared/utils/response.js';
import { REPORT_CATALOG } from './shared/reports.types.js';

const router = Router();

router.get(
  '/catalog',
  setApiContext({
    module: 'REPORTS',
    category: 'REPORTS HUB',
    subcategory: 'REPORTS CATALOG',
    controller: 'reportsController.getCatalog',
    service: 'reportsService.getCatalog',
    operation: 'List all available ERP report categories and endpoints',
  }),
  verifyToken,
  (req, res) => sendSuccess(res, REPORT_CATALOG, 'Reports catalog fetched successfully')
);

router.use('/sales', salesReportRoutes);
router.use('/purchases', purchaseReportRoutes);
router.use('/inventory', inventoryReportRoutes);
router.use('/customers', customerReportRoutes);
router.use('/suppliers', supplierReportRoutes);
router.use('/finance', financeReportRoutes);
router.use('/tax', taxReportRoutes);

export {
  salesReportRoutes,
  purchaseReportRoutes,
  inventoryReportRoutes,
  customerReportRoutes,
  supplierReportRoutes,
  financeReportRoutes,
  taxReportRoutes,
};

export default router;
