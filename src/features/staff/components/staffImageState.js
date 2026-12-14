import { MAX_STAFF_IMAGE_BYTES, SUPPORTED_STAFF_IMAGE_TYPES } from '../utils/staffConstants.js';
export { createObjectUrlLease as createLocalImagePreviewLease } from '../utils/objectUrlLease.js';

export function validateStaffImageFile(file) {
  if (!file) return { valid: false, error: 'Select an image file.' };
  if (!Number.isFinite(file.size) || file.size <= 0) return { valid: false, error: 'The selected image file is empty.' };
  if (file.size > MAX_STAFF_IMAGE_BYTES) return { valid: false, error: 'Image files must not exceed 2 MiB.' };
  if (!file.type) return { valid: false, error: 'Your browser could not identify the image format. Choose a JPEG, PNG, or WebP image.' };
  if (!SUPPORTED_STAFF_IMAGE_TYPES.has(file.type.toLowerCase())) return { valid: false, error: 'Choose a JPEG, PNG, or WebP image.' };
  return { valid: true, error: null };
}



