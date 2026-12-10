import { z } from 'zod';
import {
  toBool,
  toOptionalBool,
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  positiveQtySchema,
  nonNegativeQtySchema,
  nonNegativeMoneySchema,
  companyIdParamSchema,
  idParamSchema,
} from '../../Stock Management/shared/stockManagement.validation.js';
import { supplierIdParamSchema } from '../../Supplier Management/shared/supplierManagement.validation.js';

export {
  toBool,
  toOptionalBool,
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  positiveQtySchema,
  nonNegativeQtySchema,
  nonNegativeMoneySchema,
  companyIdParamSchema,
  idParamSchema,
  supplierIdParamSchema,
};

export const purchaseOrderIdParamSchema = z.object({
  purchaseOrderId: positiveIdSchema,
});

export const goodsReceiptIdParamSchema = z.object({
  goodsReceiptId: positiveIdSchema,
});

export const purchaseInvoiceIdParamSchema = z.object({
  invoiceId: positiveIdSchema,
});

export const purchasePaymentIdParamSchema = z.object({
  paymentId: positiveIdSchema,
});
