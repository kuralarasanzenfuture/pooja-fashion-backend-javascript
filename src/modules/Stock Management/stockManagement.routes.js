import { Router } from 'express';
import stockLocationRoutes from './stockLocations/stockLocation.routes.js';
import stockBalanceRoutes from './stockBalances/stockBalance.routes.js';
import stockMovementRoutes from './stockMovements/stockMovement.routes.js';
import stockTransferRoutes from './stockTransfers/stockTransfer.routes.js';
import stockAdjustmentRoutes from './stockAdjustments/stockAdjustment.routes.js';
import stockCountRoutes from './stockCounts/stockCount.routes.js';
import stockReservationRoutes from './stockReservations/stockReservation.routes.js';

const router = Router();

router.use('/stock-locations', stockLocationRoutes);
router.use('/stock_locations', stockLocationRoutes);
router.use('/stock-balances', stockBalanceRoutes);
router.use('/stock_balances', stockBalanceRoutes);
router.use('/stock-movements', stockMovementRoutes);
router.use('/stock_movements', stockMovementRoutes);
router.use('/stock-transfers', stockTransferRoutes);
router.use('/stock_transfers', stockTransferRoutes);
router.use('/stock-adjustments', stockAdjustmentRoutes);
router.use('/stock_adjustments', stockAdjustmentRoutes);
router.use('/stock-counts', stockCountRoutes);
router.use('/stock_counts', stockCountRoutes);
router.use('/stock-reservations', stockReservationRoutes);
router.use('/stock_reservations', stockReservationRoutes);

export {
  stockLocationRoutes,
  stockBalanceRoutes,
  stockMovementRoutes,
  stockTransferRoutes,
  stockAdjustmentRoutes,
  stockCountRoutes,
  stockReservationRoutes,
};

export default router;
