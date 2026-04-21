'use client';

// =============================================================================
// ProfilePictureUpload — profile picture uploader with crop
// =============================================================================
// Client component: allows users to upload and crop a profile picture.
// Uses react-easy-crop for in-browser image cropping before upload.
// Uploads cropped image as base64 to /api/profile/picture.
//
// AI-assisted: image selection, cropping, canvas rendering, upload handling
// =============================================================================

import { useRef, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import NextImage from 'next/image';
import { cn } from '@/lib/utils';
import type { Area } from 'react-easy-crop';

// AI-assisted: lazy-load react-easy-crop (~30KB) — only needed when the user
// enters crop mode. ssr: false because it depends on browser APIs (canvas).
// Using ComponentType cast because next/dynamic loses react-easy-crop's default prop types.
const Cropper = dynamic(() => import('react-easy-crop'), {
  ssr: false,
  loading: () => (
    <div className="flex h-80 items-center justify-center rounded bg-black/5">
      <p className="text-sm text-muted-foreground">Loading cropper…</p>
    </div>
  ),
}) as unknown as React.ComponentType<{
  image: string;
  crop: { x: number; y: number };
  zoom: number;
  aspect: number;
  cropShape: 'round' | 'rect';
  showGrid: boolean;
  onCropChange: (crop: { x: number; y: number }) => void;
  onCropComplete: (croppedArea: Area, croppedAreaPixels: Area) => void;
  onZoomChange: (zoom: number) => void;
  objectFit: 'cover' | 'contain' | 'horizontal-cover' | 'vertical-cover';
}>;

interface ProfilePictureUploadProps {
  currentPictureUrl: string | null;
  onUploadSuccess: (newUrl: string) => void;
}

type UploadStatus = 'idle' | 'selecting' | 'cropping' | 'uploading' | 'success' | 'error';

/**
 * Creates a canvas crop of the image and returns it as a base64 string.
 * AI-assisted: uses canvas to extract the cropped region, downscale to a max
 * of 512×512, and convert to WebP (or JPEG on unsupported browsers).
 */
const PROFILE_MAX_DIMENSION = 512;

async function getCroppedImg(
  imageSrc: string,
  pixelCrop: Area
): Promise<{ image: string; mimeType: string }> {
  const image = new Image();
  image.src = imageSrc;

  return new Promise((resolve, reject) => {
    image.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        reject(new Error('Failed to get canvas context'));
        return;
      }

      // AI-assisted: cap output at 512×512 to keep profile pictures lightweight.
      // The crop is square (aspect={1} on the Cropper), so both sides scale equally.
      let outWidth = pixelCrop.width;
      let outHeight = pixelCrop.height;
      if (outWidth > PROFILE_MAX_DIMENSION || outHeight > PROFILE_MAX_DIMENSION) {
        const scale = PROFILE_MAX_DIMENSION / Math.max(outWidth, outHeight);
        outWidth = Math.round(outWidth * scale);
        outHeight = Math.round(outHeight * scale);
      }

      canvas.width = outWidth;
      canvas.height = outHeight;

      // Draw the cropped image, scaling down to the output dimensions
      ctx.drawImage(
        image,
        pixelCrop.x,
        pixelCrop.y,
        pixelCrop.width,
        pixelCrop.height,
        0,
        0,
        outWidth,
        outHeight
      );

      // AI-assisted: converts cropped image to WebP for smaller file sizes.
      // Falls back to JPEG on browsers that don't support WebP canvas encoding
      // (e.g. Safari < 16). Uses a 1×1 canvas probe to detect support.
      let format: 'image/webp' | 'image/jpeg' = 'image/webp';
      try {
        const probe = document.createElement('canvas');
        probe.width = 1;
        probe.height = 1;
        if (!probe.toDataURL('image/webp').startsWith('data:image/webp')) {
          format = 'image/jpeg';
        }
      } catch {
        format = 'image/jpeg';
      }

      const quality = format === 'image/webp' ? 0.9 : 0.92;

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to convert canvas to blob'));
            return;
          }

          const reader = new FileReader();
          reader.onloadend = () => {
            const base64 = reader.result as string;
            resolve({ image: base64, mimeType: format });
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        },
        format,
        quality
      );
    };

    image.onerror = () => {
      reject(new Error('Failed to load image'));
    };
  });
}

export function ProfilePictureUpload({
  currentPictureUrl,
  onUploadSuccess,
}: ProfilePictureUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<UploadStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);

  const onCropComplete = useCallback((croppedArea: Area, croppedAreaPixels: Area) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (!file) return;

    // Validate file type
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMessage('Please select a JPEG, PNG, or WebP image.');
      setStatus('error');
      return;
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('Image must be smaller than 5MB.');
      setStatus('error');
      return;
    }

    setStatus('cropping');
    setErrorMessage(null);

    // Read file and display cropper
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedImage(reader.result as string);
    };
    reader.onerror = () => {
      setErrorMessage('Failed to read file.');
      setStatus('error');
    };
    reader.readAsDataURL(file);
  };

  const handleCropConfirm = async () => {
    if (!selectedImage || !croppedAreaPixels) {
      setErrorMessage('No image or crop area found.');
      setStatus('error');
      return;
    }

    try {
      setStatus('uploading');
      setErrorMessage(null);

      const { image, mimeType } = await getCroppedImg(selectedImage, croppedAreaPixels);

      const res = await fetch('/api/profile/picture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image, mimeType }),
      });

      let resBody: { data?: { profilePictureUrl: string }; message?: string } = {};
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('application/json')) {
        try {
          resBody = (await res.json()) as typeof resBody;
        } catch {
          // JSON parse failed
        }
      }

      if (!res.ok) {
        setStatus('error');
        setErrorMessage(resBody.message ?? `Upload failed (${res.status}). Please try again.`);
        return;
      }

      const newUrl = resBody.data?.profilePictureUrl;
      if (!newUrl) {
        setErrorMessage('No URL returned from server.');
        setStatus('error');
        return;
      }

      setSelectedImage(null);
      setStatus('success');
      onUploadSuccess(newUrl);

      // Reset after 2 seconds
      setTimeout(() => {
        setStatus('idle');
      }, 2000);
    } catch (error) {
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Network error. Please try again.');
    }
  };

  const handleCancel = () => {
    setSelectedImage(null);
    setStatus('idle');
    setErrorMessage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Show cropper UI
  if (selectedImage && (status === 'cropping' || status === 'uploading')) {
    return (
      <div className="space-y-4">
        <div className="bg-muted rounded-lg p-4">
          <div className="relative h-80 w-full bg-black/5 rounded">
            <Cropper
              image={selectedImage}
              crop={crop}
              zoom={zoom}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={setCrop}
              onCropComplete={onCropComplete}
              onZoomChange={setZoom}
              objectFit="cover"
            />
          </div>

          {/* Zoom slider */}
          <div className="mt-4">
            <label htmlFor="zoom-slider" className="text-sm font-medium text-foreground block mb-2">
              Zoom
            </label>
            <input
              id="zoom-slider"
              type="range"
              min="1"
              max="3"
              step="0.1"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.currentTarget.value))}
              className="w-full"
              aria-label="Zoom level for image cropping"
            />
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex gap-3">
          <button
            onClick={() => void handleCropConfirm()}
            disabled={status !== 'cropping'}
            className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {status === 'uploading' ? 'Uploading…' : 'Save Picture'}
          </button>
          <button
            onClick={handleCancel}
            disabled={status !== 'cropping'}
            className="flex-1 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  // Default UI
  return (
    <div className="space-y-4">
      {/* Current picture preview */}
      {currentPictureUrl && (
        <div className="flex flex-col items-center gap-3">
          <div className="relative h-24 w-24 rounded-full overflow-hidden border-2 border-border bg-muted">
            <NextImage
              src={currentPictureUrl}
              alt="Current profile"
              fill
              sizes="96px"
              className="object-cover"
            />
          </div>
          <p className="text-xs text-muted-foreground">Current profile picture</p>
        </div>
      )}

      {/* File input */}
      <div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void handleFileSelect(e)}
          disabled={status === 'uploading'}
          className="hidden"
          aria-label="Upload profile picture"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={status === 'uploading'}
          className="w-full rounded-lg border-2 border-dashed border-border bg-muted/30 px-6 py-8 text-sm font-medium text-foreground transition-colors hover:border-primary hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
        >
          {status === 'uploading' ? 'Uploading…' : 'Choose image to upload'}
        </button>
      </div>

      {/* Help text */}
      <p className="text-xs text-muted-foreground">
        JPEG, PNG, or WebP • Max 5MB • Will be cropped to a circle
      </p>

      {/* Status messages */}
      {status === 'success' && (
        <p role="status" aria-live="polite" className="text-sm text-green-600">
          Picture updated successfully!
        </p>
      )}

      {status === 'error' && errorMessage && (
        <p role="alert" className="text-sm text-red-600">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
