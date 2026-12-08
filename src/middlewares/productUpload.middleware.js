import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import BadRequestError from '../shared/errors/BadRequestError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsProductDir = path.resolve(__dirname, '..', 'uploads', 'products');

if (!fs.existsSync(uploadsProductDir)) {
  fs.mkdirSync(uploadsProductDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(uploadsProductDir)) {
      fs.mkdirSync(uploadsProductDir, { recursive: true });
    }
    cb(null, uploadsProductDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const cleanName = path
      .basename(file.originalname, ext)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-');
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${cleanName}-${unique}${ext}`);
  },
});

const imageMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/gif'];

const fileFilter = (req, file, cb) => {
  if (imageMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new BadRequestError(
        `Invalid file type: ${file.mimetype}. Allowed types: JPEG, PNG, WebP, SVG, GIF`
      ),
      false
    );
  }
};

export const productMulter = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit per image
  },
});

/**
 * Middleware supporting multipart/form-data with product_data JSON and product/variant image uploads
 */
export const handleProductUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }

  productMulter.any()(req, res, (err) => {
    if (err) {
      return next(err);
    }

    // Parse product_data if present as a JSON text field
    if (req.body && req.body.product_data) {
      try {
        const parsed = typeof req.body.product_data === 'string'
          ? JSON.parse(req.body.product_data)
          : req.body.product_data;
        req.body = { ...parsed, ...req.body };
        delete req.body.product_data;

        // Clean out any local client-side blob URLs that might have been serialized into images array
        if (Array.isArray(req.body.images)) {
          req.body.images = req.body.images.filter(
            (im) => im && typeof im.image_url === 'string' && im.image_url.trim() && !im.image_url.startsWith('blob:')
          );
        }
      } catch (jsonErr) {
        return next(new BadRequestError(`Invalid JSON in product_data: ${jsonErr.message}`));
      }
    }

    // Attach uploaded files to images array or variant images array
    if (Array.isArray(req.files) && req.files.length > 0) {
      req.body.images = Array.isArray(req.body.images) ? req.body.images : [];

      for (const file of req.files) {
        const field = file.fieldname;
        const relativeUrl = `/uploads/products/${file.filename}`;

        // Match variant_images[0], variant_images[1], variant_images_0, etc.
        const variantMatch = field.match(/^variant_images(?:\[(\d+)\]|_(\d+))/i);

        if (variantMatch) {
          req.body.variants = Array.isArray(req.body.variants) ? req.body.variants : [];
          const vIdx = parseInt(variantMatch[1] ?? variantMatch[2], 10);
          if (!req.body.variants[vIdx]) {
            req.body.variants[vIdx] = {};
          }
          req.body.variants[vIdx].images = Array.isArray(req.body.variants[vIdx].images)
            ? req.body.variants[vIdx].images
            : [];

          req.body.variants[vIdx].images.push({
            image_url: relativeUrl,
            image_key: file.filename,
            original_file_name: file.originalname,
            mime_type: file.mimetype,
            file_size: file.size,
            alt_text: file.originalname,
            display_order: req.body.variants[vIdx].images.length + 1,
            is_primary: req.body.variants[vIdx].images.length === 0,
            is_active: true,
          });
        } else if (
          field === 'product_images' ||
          field === 'images' ||
          field === 'image' ||
          field === 'file' ||
          field === 'files' ||
          field.startsWith('images') ||
          field.startsWith('product_images') ||
          field.startsWith('image_')
        ) {
          const isPrimaryExplicit = req.body.primary_image_name === file.originalname ||
            req.body.primary_image_key === file.filename ||
            (req.body.primary_image_index !== undefined && Number(req.body.primary_image_index) === req.body.images.length);

          if (isPrimaryExplicit) {
            req.body.images.forEach((im) => {
              im.is_primary = false;
            });
          }

          const hasExistingPrimary = req.body.images.some((im) => im.is_primary === true);

          req.body.images.push({
            image_url: relativeUrl,
            image_key: file.filename,
            original_file_name: file.originalname,
            mime_type: file.mimetype,
            file_size: file.size,
            alt_text: file.originalname,
            display_order: req.body.images.length + 1,
            is_primary: isPrimaryExplicit || (!hasExistingPrimary && req.body.images.length === 0),
            is_active: true,
          });
        }
      }
    }

    if (Array.isArray(req.body.variants) && req.body.variants.length === 0) {
      delete req.body.variants;
    }
    delete req.body.primary_image_index;
    delete req.body.primary_image_name;
    delete req.body.primary_image_key;

    next();
  });
};

export default {
  handleProductUpload,
  productMulter,
};
