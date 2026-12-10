import multer from 'multer';
import path from 'path';
import { randomUUID } from 'crypto';
import { open, unlink } from 'fs/promises';
import { ApiError } from '../utils/ApiError.js';

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, 'uploads/');
  },
  filename(req, file, cb) {
    cb(
      null,
      `${file.fieldname}-${Date.now()}${path.extname(file.originalname)}`
    );
  },
});

function checkFileType(file, cb) {
  const filetypes = /jpg|jpeg|png|webp/;
  const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = filetypes.test(file.mimetype);

  if (extname && mimetype) {
    return cb(null, true);
  } else {
    cb(new ApiError(400, 'Images only! Supported formats: jpg, jpeg, png, webp'));
  }
}

export const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: function (req, file, cb) {
    checkFileType(file, cb);
  },
});

const shopOwnerImageStorage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, 'uploads/');
  },
  filename(req, file, cb) {
    cb(null, `${file.fieldname}-${randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
  },
});

const imageMimeTypes = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function hasShopOwnerImageSignature(buffer, mimetype) {
  if (mimetype === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (mimetype === 'image/webp') {
    return buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP';
  }
  return false;
}

export const uploadShopOwnerImages = multer({
  storage: shopOwnerImageStorage,
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter(req, file, cb) {
    const extension = path.extname(file.originalname).toLowerCase();
    if (imageMimeTypes[extension] === file.mimetype) {
      return cb(null, true);
    }
    cb(new ApiError(400, 'Images must be JPG, PNG, or WebP files'));
  },
});

export async function verifyShopOwnerImageContent(req, res, next) {
  const files = req.files || (req.file ? [req.file] : []);
  try {
    for (const file of files) {
      const handle = await open(file.path, 'r');
      try {
        const signature = Buffer.alloc(12);
        const { bytesRead } = await handle.read(signature, 0, signature.length, 0);
        if (!hasShopOwnerImageSignature(signature.subarray(0, bytesRead), file.mimetype)) {
          throw new ApiError(400, 'Uploaded file contents do not match a supported image type');
        }
      } finally {
        await handle.close();
      }
    }
    next();
  } catch (error) {
    try {
      await Promise.all(files.map((file) => unlink(file.path)));
    } catch (cleanupError) {
      return next(cleanupError);
    }
    next(error);
  }
}
