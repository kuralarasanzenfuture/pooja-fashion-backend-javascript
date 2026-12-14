import { Router } from 'express';
import posRegisterRoutes from './posRegisters/posRegister.routes.js';
import posSessionRoutes from './posSessions/posSession.routes.js';
import paymentMethodRoutes from './paymentMethods/paymentMethod.routes.js';
import saleRoutes from './sales/sale.routes.js';
import salesReturnRoutes from './salesReturns/salesReturn.routes.js';
import salesExchangeRoutes from './salesExchanges/salesExchange.routes.js';

const router = Router();

router.use('/pos-registers', posRegisterRoutes);
router.use('/pos_registers', posRegisterRoutes);
router.use('/pos-sessions', posSessionRoutes);
router.use('/pos-register-sessions', posSessionRoutes);
router.use('/pos_register_sessions', posSessionRoutes);
router.use('/payment-methods', paymentMethodRoutes);
router.use('/payment_methods', paymentMethodRoutes);
router.use('/sales', saleRoutes);
router.use('/sales-returns', salesReturnRoutes);
router.use('/sales_returns', salesReturnRoutes);
router.use('/sales-exchanges', salesExchangeRoutes);
router.use('/sales_exchanges', salesExchangeRoutes);

export {
  posRegisterRoutes,
  posSessionRoutes,
  paymentMethodRoutes,
  saleRoutes,
  salesReturnRoutes,
  salesExchangeRoutes,
};

export default router;
