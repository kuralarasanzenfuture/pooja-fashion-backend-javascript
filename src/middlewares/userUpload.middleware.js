import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import BadRequestError from '../shared/errors/BadRequestError.js';
import { toSlug } from '../shared/utils/file.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsUsersBaseDir = path.resolve(__dirname, '..', 'uploads', 'users');

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const userId = req.params?.id || req.user?.id || 'me';
    const userDir = `user-${toSlug(String(userId)) || 'me'}`;
    const targetDir = path.join(uploadsUsersBaseDir, userDir);

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    req.userPhotoUploadDir = `/uploads/users/${userDir}`;
    cb(null, targetDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const rawName = path.basename(file.originalname, ext) || 'avatar';
    const baseSlug = toSlug(rawName).slice(0, 50) || 'avatar';
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${baseSlug}-${unique}${ext}`);
  },
});

const userPhotoMulter = multer({
  storage,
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
    fileSize: 5 * 1024 * 1024, // 5MB
  },
});

/**
 * Supports both JSON payloads and multipart/form-data avatar uploads for user profile updates.
 */
export const handleUserPhotoUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }

  userPhotoMulter.fields([
    { name: 'profile_image', maxCount: 1 },
    { name: 'avatar', maxCount: 1 },
    { name: 'photo', maxCount: 1 },
    { name: 'image', maxCount: 1 },
  ])(req, res, (err) => {
    if (err) return next(err);

    const files = req.files || {};
    const uploadedFile =
      files.profile_image?.[0] ||
      files.avatar?.[0] ||
      files.photo?.[0] ||
      files.image?.[0] ||
      null;

    if (uploadedFile) {
      const prefix = req.userPhotoUploadDir || '/uploads/users/me';
      const fileUrl = `${prefix}/${uploadedFile.filename}`;
      const fileKey = fileUrl.replace(/^\//, '');

      req.body = {
        ...req.body,
        profile_image_url: fileUrl,
        profile_image_key: fileKey,
        profile_image_name: uploadedFile.originalname,
        profile_image_mime_type: uploadedFile.mimetype,
        profile_image_size: uploadedFile.size,
      };
    } else if (req.body?.profile_image_url === 'null' || req.body?.profile_image_url === '') {
      req.body = {
        ...req.body,
        profile_image_url: null,
      };
    }

    return next();
  });
};

export default {
  handleUserPhotoUpload,
};
