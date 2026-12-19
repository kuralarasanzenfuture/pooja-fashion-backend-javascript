import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import BadRequestError from '../shared/errors/BadRequestError.js';
import { toSlug } from '../shared/utils/file.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsEmployeesBaseDir = path.resolve(__dirname, '..', 'uploads', 'employees');

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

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

const buildSafeFilename = (req, file, fallbackPrefix = 'file') => {
  const ext = path.extname(file.originalname).toLowerCase() || '.bin';
  const rawName = path.basename(file.originalname, ext) || req.body?.document_type || fallbackPrefix;
  const baseSlug = toSlug(rawName).slice(0, 60) || fallbackPrefix;
  const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  return `${baseSlug}-${unique}${ext}`;
};

const photoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const companySegment = req.body?.company_id || req.user?.company_id || req.user?.companyId || 'general';
    const folderSlug = `company-${toSlug(String(companySegment))}`;
    const targetDir = path.join(uploadsEmployeesBaseDir, folderSlug, 'photos');

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    req.employeePhotoUploadDir = `/uploads/employees/${folderSlug}/photos`;
    cb(null, targetDir);
  },
  filename: (req, file, cb) => {
    const prefix = req.body?.employee_code || req.body?.first_name || 'emp-photo';
    cb(null, buildSafeFilename(req, file, toSlug(String(prefix))));
  },
});

const documentStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const companySegment = req.body?.company_id || req.user?.company_id || req.user?.companyId || 'general';
    const empSegment = req.body?.employee_id || req.params?.employeeId || 'unassigned';
    const folderSlug = `company-${toSlug(String(companySegment))}`;
    const empSlug = `employee-${toSlug(String(empSegment))}`;
    const targetDir = path.join(uploadsEmployeesBaseDir, folderSlug, empSlug, 'documents');

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    req.employeeDocUploadDir = `/uploads/employees/${folderSlug}/${empSlug}/documents`;
    cb(null, targetDir);
  },
  filename: (req, file, cb) => {
    cb(null, buildSafeFilename(req, file, req.body?.document_type || 'document'));
  },
});

export const employeePhotoMulter = multer({
  storage: photoStorage,
  fileFilter: (req, file, cb) => {
    if (ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new BadRequestError(
          `Invalid image type: ${file.mimetype}. Allowed: JPEG, PNG, WebP, GIF`
        ),
        false
      );
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

export const employeeDocumentMulter = multer({
  storage: documentStorage,
  fileFilter: (req, file, cb) => {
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
  },
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

const parseMultipartJsonArrays = (body = {}) => {
  const parsed = { ...body };
  const arrayKeys = ['branch_assignments', 'emergency_contacts', 'bank_accounts', 'documents'];
  for (const key of arrayKeys) {
    if (typeof parsed[key] === 'string' && parsed[key].trim()) {
      try {
        parsed[key] = JSON.parse(parsed[key]);
      } catch {
        // Leave string untouched so Zod reports validation error cleanly
      }
    }
  }
  return parsed;
};

/**
 * Supports both JSON payloads and multipart/form-data photo uploads for employees.
 */
export const handleEmployeePhotoUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }

  employeePhotoMulter.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'profile_photo', maxCount: 1 },
    { name: 'profile_image', maxCount: 1 },
    { name: 'image', maxCount: 1 },
  ])(req, res, (err) => {
    if (err) return next(err);

    req.body = parseMultipartJsonArrays(req.body);
    const files = req.files || {};
    const uploadedFile =
      files.profile_image?.[0] ||
      files.photo?.[0] ||
      files.profile_photo?.[0] ||
      files.image?.[0] ||
      null;

    if (uploadedFile) {
      const prefix = req.employeePhotoUploadDir || '/uploads/employees/general/photos';
      const fileUrl = `${prefix}/${uploadedFile.filename}`;
      const fileKey = fileUrl.replace(/^\//, '');

      req.uploadedEmployeePhoto = {
        profile_image_url: fileUrl,
        profile_image_key: fileKey,
      };
      req.body = {
        ...req.body,
        profile_image_url: fileUrl,
        profile_image_key: fileKey,
      };
    }

    return next();
  });
};

/**
 * Supports both JSON metadata payloads and multipart/form-data uploads for employee documents.
 */
export const handleEmployeeDocumentUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }

  employeeDocumentMulter.any()(req, res, (err) => {
    if (err) return next(err);

    const uploadedFile = Array.isArray(req.files) && req.files.length > 0 ? req.files[0] : null;
    if (uploadedFile) {
      const prefix = req.employeeDocUploadDir || '/uploads/employees/general/documents';
      const fileUrl = `${prefix}/${uploadedFile.filename}`;
      const fileKey = fileUrl.replace(/^\//, '');

      req.uploadedEmployeeFile = {
        file_name: uploadedFile.originalname,
        file_key: fileKey,
        file_url: fileUrl,
        mime_type: uploadedFile.mimetype,
        file_size_bytes: uploadedFile.size,
      };

      req.body = {
        ...req.body,
        file_name: req.body?.file_name || uploadedFile.originalname,
        file_key: fileKey,
        file_url: fileUrl,
        mime_type: uploadedFile.mimetype,
        file_size_bytes: uploadedFile.size,
      };
    }

    return next();
  });
};
