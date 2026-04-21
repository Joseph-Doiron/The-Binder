'use client';

// =============================================================================
// AiCardSearchPanel — interactive image capture / upload panel
// =============================================================================
// Shown only to premium users inside AiCardSearch.
// "Take Photo" calls getUserMedia to prompt the browser for camera permission
// and shows a live viewfinder; "Capture" snapshots the frame via <canvas>.
// "Upload Image" opens a regular file picker (gallery / file system).
// Selected / captured image is previewed locally. Backend submission wired up later.
//
// AI-assisted: getUserMedia viewfinder, canvas snapshot, drag-and-drop drop zone,
// FileReader preview, and accessible error/status handling.
// =============================================================================

import { useState, useRef, useCallback, useEffect } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { CardResult } from '@/components/cards/CardSearchForm';
import { CardSearchResultsSkeleton } from '@/components/cards/CardLoadingSkeletons';
import { useCollectionContext } from '@/contexts/CollectionContext';
import { CollectionSelect } from '@/components/cards/CollectionSelect';
import type {
  ExternalCard,
  GleamVisionMatch,
  GleamVisionIdentifyResult,
  GleamVisionMultiResult,
  ApiResponse,
  ApiError,
  SubscriptionTier,
} from '@/types';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ACCEPTED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Shared camera SVG path data — used in the capture button, Take Photo button, and drop-zone icon
const CAMERA_BODY_PATH =
  'M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z';
const CAMERA_LENS_PATH =
  'M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z';

// 'denied' is a terminal state — the browser has stored a denial so we must
// not call getUserMedia again (it would reject instantly and cause a flash).
type CameraState = 'idle' | 'starting' | 'active' | 'denied';
type IdentifyStatus = 'idle' | 'loading' | 'success' | 'error';
type SearchMode = 'single' | 'multi';

interface MultiCardResult {
  cropB64: string;
  confident: boolean;
  cards: ExternalCard[];
}

interface AiCardSearchPanelProps {
  /** How many AI identifications the user has already used this month. */
  initialUsed: number;
  /** The user's monthly identification limit for their tier. */
  limit: number;
  /** The user's subscription tier — used to show contextual upgrade prompts at the usage limit. */
  subscriptionTier: SubscriptionTier;
  /** Whether the GleamVision service is currently reachable. */
  isServiceOnline: boolean;
}

// AI-assisted: converts a base64 data URL to a File for FormData submission
function dataUrlToFile(dataUrl: string, fileName: string): File {
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] ?? 'image/webp';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], fileName, { type: mime });
}

// AI-assisted: runtime check for WebP canvas encoding support.
// Safari < 16 and some older browsers silently fall back to PNG when you
// call canvas.toDataURL('image/webp'). This detects that by creating a
// tiny 1×1 canvas and checking the output MIME.
let _supportsWebP: boolean | null = null;
function supportsWebPCanvas(): boolean {
  if (_supportsWebP !== null) return _supportsWebP;
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    _supportsWebP = c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    _supportsWebP = false;
  }
  return _supportsWebP;
}

// AI-assisted: converts an image to WebP (or JPEG on unsupported browsers)
// and caps at AI_MAX_DIMENSION to reduce upload size and GPU memory usage.
// 2048 px is enough for the YOLO multi-card detector (~680 px per card in a
// 3×3 binder page) while cutting 12 MP phone photos down significantly.
const WEBP_QUALITY = 0.85;
const JPEG_FALLBACK_QUALITY = 0.88;
const AI_MAX_DIMENSION = 2048;

function convertToWebP(dataUrl: string): Promise<{ dataUrl: string; ext: string }> {
  return new Promise((resolve, reject) => {
    const img = new globalThis.Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > AI_MAX_DIMENSION || height > AI_MAX_DIMENSION) {
        const scale = AI_MAX_DIMENSION / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      if (supportsWebPCanvas()) {
        resolve({ dataUrl: canvas.toDataURL('image/webp', WEBP_QUALITY), ext: 'webp' });
      } else {
        // Fallback to JPEG on browsers without WebP canvas support
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', JPEG_FALLBACK_QUALITY), ext: 'jpg' });
      }
    };
    img.onerror = () => reject(new Error('Failed to load image for conversion'));
    img.src = dataUrl;
  });
}

// AI-assisted: standalone scaler used by fallback paths when convertToWebP
// rejects entirely (e.g. canvas context unavailable). Ensures large images
// are still capped even without format conversion.
function scaleDataUrl(dataUrl: string, maxDim = AI_MAX_DIMENSION): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new globalThis.Image();
    img.onload = () => {
      let { width, height } = img;
      if (width <= maxDim && height <= maxDim) {
        resolve(dataUrl);
        return;
      }
      const scale = maxDim / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', JPEG_FALLBACK_QUALITY));
    };
    img.onerror = () => resolve(dataUrl); // absolute last resort: use original
    img.src = dataUrl;
  });
}

// AI-assisted: maps a GleamVisionMatch to the shared ExternalCard shape for display
function gleamMatchToExternalCard(match: GleamVisionMatch): ExternalCard {
  const typeLabel = [match.supertype, ...match.subtypes].filter(Boolean).join(' — ');
  return {
    id: match.card_id,
    name: match.name,
    game: 'pokemon',
    type: typeLabel,
    description: '',
    imageUrl: match.images.large || match.images.small,
    setName: match.set_id,
    cardNumber: match.number,
    attributes: {
      rarity: match.rarity,
      types: match.types,
    },
  };
}

// AI-assisted: per-detected-card row — crop pinned on the left, all match
// candidates in a horizontally-scrollable strip on mobile, filling the row on desktop.
function MultiCardCarousel({ result, index }: { result: MultiCardResult; index: number }) {
  return (
    <div className="flex gap-2 rounded-xl border border-border bg-background p-3">
      {/* Original crop — fixed reference thumbnail */}
      <div className="relative w-[38vw] shrink-0 sm:w-44 sm:shrink-0">
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-border bg-muted">
          <Image
            src={`data:image/jpeg;base64,${result.cropB64}`}
            alt={`Detected card ${index + 1}`}
            fill
            className="object-contain"
            unoptimized
          />
        </div>
        {!result.confident && (
          <p className="mt-1 text-center text-[10px] leading-tight text-amber-600">
            Low confidence
          </p>
        )}
      </div>

      {/* Divider */}
      <div className="w-px shrink-0 self-stretch bg-border" aria-hidden="true" />

      {/* Results strip — scrolls on mobile, fills remaining width on desktop */}
      {result.cards.length === 0 ? (
        <p className="flex items-center px-2 text-xs text-muted-foreground">No match found</p>
      ) : (
        <div
          className="flex flex-1 gap-2 overflow-x-auto pb-1 pe-3 sm:overflow-visible sm:pb-0 sm:pe-0"
          aria-label={`Match candidates for detected card ${index + 1}`}
        >
          {result.cards.map((card) => (
            <div
              key={card.id}
              className="w-[38vw] shrink-0 sm:w-auto sm:flex-1 sm:min-w-0 [&>*]:h-full"
            >
              <CardResult card={card} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AiCardSearchPanel({
  initialUsed,
  limit,
  subscriptionTier,
  isServiceOnline: initialIsServiceOnline,
}: AiCardSearchPanelProps) {
  const {
    allCollections,
    collectionsLoading,
    collectionsError,
    selectedCollectionId,
    onCollectionChange,
    fetchCountsForCards,
  } = useCollectionContext();

  const [checksUsed, setChecksUsed] = useState(initialUsed);
  const [searchMode, setSearchMode] = useState<SearchMode>('multi');
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [sizeKb, setSizeKb] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [cameraState, setCameraState] = useState<CameraState>('idle');
  const [identifyStatus, setIdentifyStatus] = useState<IdentifyStatus>('idle');
  const [identifyError, setIdentifyError] = useState<string | null>(null);
  const [identifyResults, setIdentifyResults] = useState<ExternalCard[]>([]);
  const [multiResults, setMultiResults] = useState<MultiCardResult[]>([]);
  // Health check polling state
  const [isServiceOnline, setIsServiceOnline] = useState(initialIsServiceOnline);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [isConverting, setIsConverting] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  // Hidden canvas used only to grab a single frame — never rendered visibly.
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Holds the live stream so we can stop all tracks when done.
  const streamRef = useRef<MediaStream | null>(null);
  // Plain file picker for upload path.
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Stop camera stream and return to idle state
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraState('idle');
  }, []);

  // Ensure the stream is released if the component unmounts while camera is open
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // Check permission state on mount via the Permissions API (where supported).
  // If already denied we go straight to 'denied' so the button is disabled
  // before the user clicks — no flash, no redundant getUserMedia call.
  // We also listen for changes so the button re-enables if the user grants
  // access from browser settings while the page is open.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions) return;
    let permissionStatus: PermissionStatus | null = null;

    navigator.permissions
      .query({ name: 'camera' as PermissionName })
      .then((status) => {
        permissionStatus = status;
        if (status.state === 'denied') setCameraState('denied');

        status.onchange = () => {
          if (status.state === 'denied') {
            setCameraState('denied');
          } else if (status.state === 'granted' || status.state === 'prompt') {
            // User re-enabled access in settings — allow them to try again
            setCameraState((prev) => (prev === 'denied' ? 'idle' : prev));
            setError(null);
          }
        };
      })
      .catch(() => {
        // Permissions API not available (e.g. Firefox pre-130) — ignore and let
        // getUserMedia surface its own error if needed.
      });

    return () => {
      if (permissionStatus) permissionStatus.onchange = null;
    };
  }, []);

  // --- Take Photo: request camera permission + start viewfinder ---
  const startCamera = useCallback(async () => {
    // Guard: permission is already stored as denied — do nothing.
    // The button should be disabled in this state, but guard defensively.
    if (cameraState === 'denied') return;

    setError(null);
    setCameraState('starting');
    try {
      // Prefer rear camera on mobile; desktop falls back to default camera
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraState('active');
      // Attach stream to video element once it is in the DOM
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        // Transition to 'denied' — suppresses any future flash on re-click
        setCameraState('denied');
        setError(
          'Camera permission was denied. To use this feature, allow camera access in your browser\u2019s site settings and reload the page.'
        );
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setCameraState('idle');
        setError('No camera was found on this device.');
      } else {
        setCameraState('idle');
        setError('Could not start the camera. Please try uploading an image instead.');
      }
    }
  }, [cameraState]);

  // Called after cameraState transitions to 'active' — attach stream to <video>
  // (handles the case where videoRef wasn't available inside startCamera yet)
  useEffect(() => {
    if (cameraState === 'active' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraState]);

  // Mount-time check: the server-side prop may be stale (page could have loaded
  // minutes ago), so always re-verify actual service state on mount (= each tab switch).
  useEffect(() => {
    let isMounted = true;
    const check = async () => {
      try {
        const res = await fetch('/api/status', { signal: AbortSignal.timeout(3000) });
        if (res.ok) {
          const body = (await res.json()) as { data?: { aiAvailable?: boolean } };
          if (isMounted) setIsServiceOnline(!!body.data?.aiAvailable);
        } else if (isMounted) {
          setIsServiceOnline(false);
        }
      } catch {
        if (isMounted) setIsServiceOnline(false);
      }
    };
    void check();
    return () => {
      isMounted = false;
    };
  }, []); // runs once on mount (= each tab switch, since component unmounts on tab change)

  // Recovery polling — runs whenever the service is offline.
  // Polls /api/status every 2.5 s indefinitely until the service comes back.
  // Each request also triggers GleamVision's cold-start warm-up (the service only
  // begins starting when a health endpoint is hit, and takes up to 60 s to be ready).
  useEffect(() => {
    if (isServiceOnline) {
      setIsCheckingHealth(false);
      return;
    }

    setIsCheckingHealth(true);
    let isMounted = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      if (!isMounted) return;
      try {
        const res = await fetch('/api/status', { signal: AbortSignal.timeout(3000) });
        if (res.ok) {
          const body = (await res.json()) as { data?: { aiAvailable?: boolean } };
          if (body.data?.aiAvailable && isMounted) {
            setIsServiceOnline(true);
            setIsCheckingHealth(false);
            return; // stop — cleanup handles the rest
          }
        }
      } catch {
        // Continue polling — each request keeps the warm-up process alive
      }
      if (isMounted) {
        timeoutId = setTimeout(poll, 2500);
      }
    };

    void poll();

    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [isServiceOnline]);

  // Heartbeat — runs when the service is online.
  // Checks every 30 s to detect mid-session outages (service idles down after inactivity)
  // and to keep hitting the health endpoint so the service stays warm.
  useEffect(() => {
    if (!isServiceOnline) return;

    const intervalId = setInterval(async () => {
      try {
        const res = await fetch('/api/status', { signal: AbortSignal.timeout(3000) });
        if (!res.ok) {
          setIsServiceOnline(false);
          return;
        }
        const body = (await res.json()) as { data?: { aiAvailable?: boolean } };
        if (!body.data?.aiAvailable) setIsServiceOnline(false);
      } catch {
        // Transient network error — don't flip offline; let the next heartbeat decide
      }
    }, 30_000);

    return () => clearInterval(intervalId);
  }, [isServiceOnline]);

  const resetIdentify = useCallback(() => {
    setIdentifyStatus('idle');
    setIdentifyError(null);
    setIdentifyResults([]);
    setMultiResults([]);
  }, []);

  // --- Capture: draw current video frame onto canvas, convert to WebP ---
  // AI-assisted: captures at native resolution, scales + converts to WebP
  const capturePhoto = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);

    const rawDataUrl = canvas.toDataURL('image/png');
    stopCamera();
    setIsConverting(true);
    try {
      const { dataUrl: converted, ext } = await convertToWebP(rawDataUrl);
      setPreview(converted);
      setFileName(`camera-capture.${ext}`);
    } catch {
      // Fallback: scale even if format conversion fails
      const scaled = await scaleDataUrl(rawDataUrl);
      setPreview(scaled);
      setFileName('camera-capture.jpg');
    } finally {
      setIsConverting(false);
    }
    setSizeKb(null);
    resetIdentify();
  }, [stopCamera, resetIdentify]);

  // --- File upload path ---
  // AI-assisted: reads the selected file and converts to WebP client-side.
  // Full resolution preserved; blocks further uploads until conversion finishes.
  const processFile = useCallback(
    (file: File) => {
      setError(null);
      if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
        setError('Unsupported file type. Please select a JPG, PNG, or WEBP image.');
        return;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setError('Image is too large. Please select an image 10 MB or smaller.');
        return;
      }
      setIsConverting(true);
      const reader = new FileReader();
      reader.onload = async (e) => {
        const rawDataUrl = e.target?.result as string;
        try {
          const { dataUrl: converted, ext } = await convertToWebP(rawDataUrl);
          setPreview(converted);
          const baseName = file.name.replace(/\.[^.]+$/, '');
          setFileName(`${baseName}.${ext}`);
          // Estimate converted size from base64 length
          const base64Part = converted.split(',')[1] ?? '';
          setSizeKb(Math.round((base64Part.length * 3) / 4 / 1024));
        } catch {
          // Fallback: scale even if format conversion fails
          const scaled = await scaleDataUrl(rawDataUrl);
          setPreview(scaled);
          const baseName = file.name.replace(/\.[^.]+$/, '');
          setFileName(`${baseName}.jpg`);
          const base64Part = scaled.split(',')[1] ?? '';
          setSizeKb(Math.round((base64Part.length * 3) / 4 / 1024));
        } finally {
          setIsConverting(false);
        }
        resetIdentify();
      };
      reader.readAsDataURL(file);
    },
    [resetIdentify]
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) processFile(file);
      e.target.value = '';
    },
    [processFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) processFile(file);
    },
    [processFile]
  );

  const clearImage = () => {
    setPreview(null);
    setFileName(null);
    setSizeKb(null);
    setError(null);
    resetIdentify();
  };

  // AI-assisted: sends the captured/uploaded image to the identify endpoint
  const handleIdentify = useCallback(async () => {
    if (!preview || !fileName) return;

    // Guard: service not available
    if (!isServiceOnline) {
      setIdentifyError('AI service is unavailable. Please wait for it to come online.');
      return;
    }

    setIdentifyStatus('loading');
    setIdentifyError(null);
    setIdentifyResults([]);
    setMultiResults([]);
    try {
      const file = dataUrlToFile(preview, fileName);
      const formData = new FormData();
      formData.append('file', file);

      if (searchMode === 'single') {
        const res = await fetch('/api/gleamvision/identify', {
          method: 'POST',
          body: formData,
        });
        if (!res.ok) {
          if (res.status === 502 || res.status === 503 || res.status === 504) {
            setIsServiceOnline(false);
          }
          const body: ApiError = await res.json().catch(() => ({
            error: 'Error',
            message: 'An unexpected error occurred.',
            statusCode: res.status,
          }));
          setIdentifyError(body.message);
          setIdentifyStatus('error');
          return;
        }
        const body: ApiResponse<GleamVisionIdentifyResult> = await res.json();
        // card_detected can be false even when top_matches is populated (low confidence).
        // Use the matches array as the real indicator of whether anything was found.
        const matches = body.data.top_matches ?? [];
        const resultCards = matches.map(gleamMatchToExternalCard);
        setIdentifyResults(resultCards);
        void fetchCountsForCards(resultCards);
      } else {
        const res = await fetch('/api/gleamvision/identify_multi', {
          method: 'POST',
          body: formData,
        });
        if (!res.ok) {
          if (res.status === 502 || res.status === 503 || res.status === 504) {
            setIsServiceOnline(false);
          }
          const body: ApiError = await res.json().catch(() => ({
            error: 'Error',
            message: 'An unexpected error occurred.',
            statusCode: res.status,
          }));
          setIdentifyError(body.message);
          setIdentifyStatus('error');
          return;
        }
        // AI-assisted: maps each detected card entry to a local MultiCardResult,
        // preserving all top_matches as a carousel of candidates.
        const body: ApiResponse<GleamVisionMultiResult> = await res.json();
        const detectedCards = body.data.cards ?? [];
        const multiCardResults = detectedCards.map((c) => ({
          cropB64: c.crop_b64,
          confident: c.confident,
          cards: c.top_matches.map(gleamMatchToExternalCard),
        }));
        setMultiResults(multiCardResults);
        const allMatchCards = multiCardResults.flatMap((r) => r.cards);
        void fetchCountsForCards(allMatchCards);
      }

      setIdentifyStatus('success');
      setChecksUsed((prev) => prev + 1);
    } catch {
      setIdentifyError('Something went wrong. Please try again.');
      setIdentifyStatus('error');
    }
  }, [preview, fileName, searchMode, fetchCountsForCards, isServiceOnline]);

  // Hidden canvas — never shown, used only for snapshot
  const hiddenCanvas = <canvas ref={canvasRef} className="hidden" aria-hidden="true" />;

  // Hidden file input for uploads
  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      className="sr-only"
      aria-hidden="true"
      tabIndex={-1}
      onChange={handleFileChange}
    />
  );

  const atLimit = checksUsed >= limit;
  const usagePercent = limit > 0 ? Math.min((checksUsed / limit) * 100, 100) : 100;

  return (
    <div className="space-y-4">
      {/* ------------------------------------------------------------------ */}
      {/* Monthly usage indicator                                             */}
      {/* ------------------------------------------------------------------ */}
      {/* AI-assisted: usage progress bar with accessible live region */}
      <div
        className="rounded-lg border border-border bg-muted/30 px-4 py-3"
        aria-label={`AI checks used: ${checksUsed} of ${limit} this month`}
      >
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>AI checks this month</span>
          <span className={atLimit ? 'font-semibold text-red-600' : ''} aria-live="polite">
            {checksUsed} / {limit}
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              atLimit ? 'bg-red-500' : usagePercent >= 80 ? 'bg-amber-500' : 'bg-primary'
            )}
            style={{ width: `${usagePercent}%` }}
            role="progressbar"
            aria-valuenow={checksUsed}
            aria-valuemin={0}
            aria-valuemax={limit}
          />
        </div>
        {atLimit && (
          <p className="mt-1.5 text-xs text-red-600">
            {/* AI-assisted: upgrade nudge for premium users who hit their monthly limit */}
            {subscriptionTier === 'premium' ? (
              <>
                Monthly limit reached.{' '}
                <a
                  href="/premium"
                  className="font-medium underline underline-offset-2 hover:text-red-700"
                >
                  Upgrade to Premium Plus
                </a>{' '}
                for 300 checks/month.
              </>
            ) : (
              'Monthly limit reached. Resets on the 1st of next month.'
            )}
          </p>
        )}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Search mode toggle                                                   */}
      {/* ------------------------------------------------------------------ */}
      <div
        className="flex overflow-hidden rounded-lg border border-border"
        role="group"
        aria-label="Search mode"
      >
        <button
          type="button"
          onClick={() => {
            setSearchMode('single');
            resetIdentify();
          }}
          className={cn(
            'flex-1 px-4 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary/30',
            searchMode === 'single'
              ? 'bg-primary text-primary-foreground'
              : 'bg-background text-foreground hover:bg-muted'
          )}
          aria-pressed={searchMode === 'single'}
        >
          Single Card
        </button>
        <button
          type="button"
          onClick={() => {
            setSearchMode('multi');
            resetIdentify();
          }}
          className={cn(
            'flex-1 border-l border-border px-4 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary/30',
            searchMode === 'multi'
              ? 'bg-primary text-primary-foreground'
              : 'bg-background text-foreground hover:bg-muted'
          )}
          aria-pressed={searchMode === 'multi'}
        >
          Multi Card
        </button>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {searchMode === 'single'
          ? 'More accurate — identifies one card per photo.'
          : 'Detects up to 20 cards in a single photo.'}
      </p>

      {hiddenCanvas}
      {fileInput}

      {/* ------------------------------------------------------------------ */}
      {/* Live viewfinder — only once the stream is active                    */}
      {/* ------------------------------------------------------------------ */}
      {cameraState === 'active' && (
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-xl border border-border bg-black">
            {}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full rounded-xl"
              aria-label="Live camera viewfinder"
            />
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={capturePhoto}
              className="flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              {/* Shutter icon */}
              <svg
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
                <path strokeLinecap="round" strokeLinejoin="round" d={CAMERA_BODY_PATH} />
              </svg>
              Capture
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="rounded-lg border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Image preview state                                                  */}
      {/* ------------------------------------------------------------------ */}
      {cameraState !== 'active' && (preview || isConverting) && (
        <div className="space-y-4">
          <div className="relative mx-auto aspect-[3/4] w-full max-w-xs overflow-hidden rounded-xl border border-border bg-muted">
            {preview ? (
              <Image
                src={preview}
                alt={fileName ?? 'Selected card image'}
                fill
                className="object-contain"
                unoptimized // data: URLs cannot go through Next.js Image Optimisation
              />
            ) : null}
            {/* AI-assisted: shows a spinner overlay while the image is being converted to WebP */}
            {isConverting && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-background/70">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-primary" />
                <p className="mt-3 text-sm font-medium text-foreground" aria-live="polite">
                  Converting image…
                </p>
              </div>
            )}
          </div>

          {!isServiceOnline && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-sm font-medium text-amber-900">
                {isCheckingHealth
                  ? '⏳ AI service is starting up. This typically takes up to a minute. Retrying automatically. Please wait…'
                  : '⚠️ AI service is unavailable. Please try again in a moment.'}
              </p>
            </div>
          )}

          {fileName && (
            <p className="text-center text-xs text-muted-foreground" aria-live="polite">
              {fileName}
              {sizeKb !== null && <span className="ml-2">({sizeKb} KB)</span>}
            </p>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            {/* Collection dropdown — shared selector for all identified cards */}
            <div className="sm:flex-1">
              <CollectionSelect
                id="ai-collection-select"
                collections={allCollections}
                value={selectedCollectionId}
                onChange={onCollectionChange}
                loading={collectionsLoading}
                error={collectionsError}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={startCamera}
                disabled={cameraState === 'denied' || isConverting}
                aria-disabled={cameraState === 'denied' || isConverting}
                title={
                  cameraState === 'denied'
                    ? 'Camera access is blocked. Update your browser site settings to allow it.'
                    : undefined
                }
                className="rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Retake Photo
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isConverting}
                aria-disabled={isConverting || undefined}
                className="rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Choose Different Image
              </button>
              <button
                type="button"
                onClick={clearImage}
                disabled={isConverting}
                aria-disabled={isConverting || undefined}
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Remove
              </button>
            </div>
          </div>

          {/* Identify action / status / results */}
          {identifyStatus === 'idle' && (
            <button
              type="button"
              onClick={handleIdentify}
              disabled={atLimit || !isServiceOnline || isConverting}
              aria-disabled={atLimit || !isServiceOnline || isConverting}
              title={
                !isServiceOnline
                  ? 'AI service is unavailable. Please wait for it to come online.'
                  : atLimit
                    ? 'Monthly limit reached. Resets on the 1st of next month.'
                    : undefined
              }
              className="w-full rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {!isServiceOnline
                ? 'Waiting for AI service…'
                : searchMode === 'single'
                  ? 'Identify Card'
                  : 'Identify Cards'}
            </button>
          )}

          {identifyStatus === 'loading' && (
            <div className="space-y-4" aria-live="polite">
              <p className="text-sm text-muted-foreground">
                {searchMode === 'single' ? 'Identifying card…' : 'Identifying cards…'}
              </p>
              <CardSearchResultsSkeleton count={searchMode === 'single' ? 4 : 6} />
            </div>
          )}

          {identifyStatus === 'error' && identifyError && (
            <div className="space-y-3">
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {identifyError}
              </p>
              <button
                type="button"
                onClick={handleIdentify}
                className="w-full rounded-lg border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                Try Again
              </button>
            </div>
          )}

          {identifyStatus === 'success' &&
            searchMode === 'single' &&
            identifyResults.length === 0 && (
              <p className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-center text-sm text-muted-foreground">
                No matching cards found. Try a clearer photo.
              </p>
            )}

          {identifyStatus === 'success' &&
            searchMode === 'single' &&
            identifyResults.length > 0 && (
              <div>
                <p className="mb-4 text-sm text-muted-foreground">
                  {identifyResults.length} match{identifyResults.length !== 1 ? 'es' : ''} found
                </p>
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {identifyResults.map((card) => (
                    <CardResult key={card.id} card={card} />
                  ))}
                </div>
              </div>
            )}

          {identifyStatus === 'success' && searchMode === 'multi' && multiResults.length === 0 && (
            <p className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-center text-sm text-muted-foreground">
              No cards detected. Try a clearer photo with better lighting.
            </p>
          )}

          {identifyStatus === 'success' && searchMode === 'multi' && multiResults.length > 0 && (
            <div>
              <p className="mb-4 text-sm text-muted-foreground">
                {multiResults.length} card{multiResults.length !== 1 ? 's' : ''} detected
              </p>
              <div className="space-y-4">
                {multiResults.map((result, i) => (
                  <MultiCardCarousel key={`crop-${i}`} result={result} index={i} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Drop zone — shown when viewfinder is not active and no preview       */}
      {/* ------------------------------------------------------------------ */}
      {cameraState !== 'active' && !preview && !isConverting && (
        <div
          role="region"
          aria-label="Card image upload area. Drag and drop a file, or use the buttons below."
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-16 text-center transition-colors',
            isDragging ? 'border-primary bg-primary/5' : 'border-border bg-muted/30'
          )}
        >
          <svg
            aria-hidden="true"
            className="h-12 w-12 text-muted-foreground/50"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d={CAMERA_BODY_PATH} />
            <path strokeLinecap="round" strokeLinejoin="round" d={CAMERA_LENS_PATH} />
          </svg>

          <p className="mt-4 text-base font-medium text-foreground">
            {isDragging ? 'Drop your image here' : 'Capture or upload a card photo'}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Drag &amp; drop, or use the options below. JPG, PNG, WEBP — up to 10 MB.
          </p>

          {/* Inline status while the browser permission dialog is open */}
          {cameraState === 'starting' && (
            <div
              className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"
              aria-live="polite"
            >
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-muted border-t-primary" />
              Waiting for camera permission…
            </div>
          )}

          <div
            className={cn(
              'mt-6 flex flex-wrap justify-center gap-3',
              cameraState === 'starting' && 'hidden'
            )}
          >
            {/* Take Photo — calls getUserMedia, prompts browser camera permission */}
            <button
              type="button"
              onClick={startCamera}
              disabled={cameraState === 'denied'}
              aria-disabled={cameraState === 'denied'}
              title={
                cameraState === 'denied'
                  ? 'Camera access is blocked. Update your browser site settings to allow it.'
                  : undefined
              }
              className="flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d={CAMERA_BODY_PATH} />
                <path strokeLinecap="round" strokeLinejoin="round" d={CAMERA_LENS_PATH} />
              </svg>
              Take Photo
            </button>

            {/* Upload Image — opens file picker */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 rounded-lg border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                />
              </svg>
              Upload Image
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Error message                                                        */}
      {/* ------------------------------------------------------------------ */}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      <p className="text-center text-xs text-muted-foreground">
        Powered by GleamVision AI. Results show top Pokémon TCG matches.
      </p>
    </div>
  );
}
