import { blobToDataUrl, loadImage } from '@/lib/utils';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export interface PreparedImage {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

export function validateImageFile(file: File) {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return 'That file type isn’t supported. Use a JPG, PNG or WebP image.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'That image is over 15 MB. Try a smaller one — the atelier can work with less.';
  }
  return null;
}

export async function prepareImage(
  source: File | Blob | string,
  maxDimension = 1600,
): Promise<PreparedImage> {
  let image: ImageBitmap | HTMLImageElement | null = null;
  let objectUrl: string | null = null;
  try {
    if (typeof source === 'string') {
      image = await loadHtmlImage(source);
    } else if (typeof createImageBitmap === 'function') {
      try {
        image = await createImageBitmap(source, { imageOrientation: 'from-image' });
      } catch {
        objectUrl = URL.createObjectURL(source);
        image = await loadHtmlImage(objectUrl);
      }
    } else {
      objectUrl = URL.createObjectURL(source);
      image = await loadHtmlImage(objectUrl);
    }
    if (!image) throw new Error('That image could not be opened.');

    const sourceWidth = 'naturalWidth' in image ? image.naturalWidth : image.width;
    const sourceHeight = 'naturalHeight' in image ? image.naturalHeight : image.height;
    if (!sourceWidth || !sourceHeight) throw new Error('That image appears to be empty.');
    const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not open a canvas.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image as CanvasImageSource, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('The image could not be prepared.'))),
        'image/jpeg',
        0.92,
      );
    });
    const dataUrl = await blobToDataUrl(blob);
    return { dataUrl, blob, width, height };
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (image && 'close' in image && typeof image.close === 'function') image.close();
  }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('We couldn’t read that image. Try another portrait.'));
    image.src = src;
  });
}

export function captureVideoFrame(video: HTMLVideoElement): { canvas: HTMLCanvasElement; dataUrl: string } {
  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 960;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not capture the camera frame.');
  // Mirror the front camera so the photo matches the AR mirror the user saw.
  context.translate(width, 0);
  context.scale(-1, 1);
  context.drawImage(video, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  return { canvas, dataUrl };
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  return response.blob();
}

/**
 * Keeps saved-look payloads friendly to localStorage. The full-resolution
 * try-on result is preserved for the current session; the keep-sake is a
 * 900 px JPEG that still looks generous in the gallery and exports.
 */
export async function compressImageDataUrl(
  dataUrl: string,
  maxDimension = 900,
  quality = 0.82,
): Promise<string> {
  const image = await loadImage(dataUrl);
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return dataUrl;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}
