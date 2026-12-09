import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import BadRequestError from '../shared/errors/BadRequestError.js';
import { toSlug } from '../shared/utils/file.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsCustomersBaseDir = path.resolve(__dirname, '..', 'uploads', 'customers');

const ALLOWED_DOCUMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const companySegment = req.body?.company_id || req.user?.company_id || req.user?.companyId || 'general';
    const customerSegment = req.body?.customer_id || req.params?.customerId || 'unassigned';
    const folderSlug = `company-${toSlug(String(companySegment))}`;
    const customerSlug = `customer-${toSlug(String(customerSegment))}`;
    const targetDir = path.join(uploadsCustomersBaseDir, folderSlug, customerSlug);

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    req.customerUploadDir = `/uploads/customers/${folderSlug}/${customerSlug}`;
    cb(null, targetDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.bin';
    const rawDocType = req.body?.document_type || 'document';
    const baseSlug = toSlug(path.basename(file.originalname, ext) || rawDocType).slice(0, 60);
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${baseSlug}-${unique}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (ALLOWED_DOCUMENT_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new BadRequestError(
        `Unsupported document file type: ${file.mimetype}. Allowed: PDF, Images (JPG/PNG/WebP/GIF), Office Docs, CSV, TXT`
      ),
      false
    );
  }
};

export const customerDocumentMulter = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB per document
  },
});

/**
 * Supports both application/json metadata payloads and multipart/form-data file uploads.
 */
export const handleCustomerDocumentUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }

  customerDocumentMulter.any()(req, res, (err) => {
    if (err) {
      return next(err);
    }

    const uploadedFile = Array.isArray(req.files) && req.files.length > 0 ? req.files[0] : null;
    if (uploadedFile) {
      const folderUrlPrefix = req.customerUploadDir || '/uploads/customers/general';
      const fileUrl = `${folderUrlPrefix}/${uploadedFile.filename}`;
      const fileKey = fileUrl.replace(/^\//, '');

      req.uploadedCustomerFile = {
        file_name: uploadedFile.originalname,
        file_key: fileKey,
        file_url: fileUrl,
        mime_type: uploadedFile.mimetype,
        file_size: uploadedFile.size,
      };

      req.body = {
        ...req.body,
        file_name: req.body?.file_name || uploadedFile.originalname,
        file_key: req.body?.file_key || fileKey,
        file_url: req.body?.file_url || fileUrl,
        mime_type: req.body?.mime_type || uploadedFile.mimetype,
        file_size: req.body?.file_size !== undefined ? req.body.file_size : uploadedFile.size,
      };
    }

    return next();
  });
};

export default {
  customerDocumentMulter,
  handleCustomerDocumentUpload,
};

