import * as addProductService from './addProduct.service.js';
import { sendCreated } from '../../../shared/utils/response.js';

export const createCompleteProduct = async (req, res, next) => {
  try {
    const rawData = req.body.product ? { ...req.body.product, ...req.body } : req.body;
    const companyId =
      req.user?.company_id ||
      req.user?.companyId ||
      rawData.company_id ||
      req.body.product?.company_id ||
      1;

    const data = {
      ...rawData,
      company_id: companyId,
      created_by: req.user?.id || req.user?.userId || rawData.created_by,
      _uploaded_files: req.files ? Object.values(req.files).flat() : [],
    };

    const product = await addProductService.createCompleteProduct(data);
    return sendCreated(res, product, 'Product and variants created successfully');
  } catch (error) {
    return next(error);
  }
};

export default {
  createCompleteProduct,
};
