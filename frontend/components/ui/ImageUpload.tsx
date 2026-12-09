'use client';
import { useState, useRef, useCallback, useEffect } from 'react';
import { Upload, X, ImagePlus, CheckCircle2 } from 'lucide-react';
import { describeApiFailure } from '@/lib/api';
import { TransferPanel } from './TransferPanel';

interface ImageUploadProps {
  currentImage?: string | null;
  onUpload: (url: string) => void;
  onDelete?: () => void;
  className?: string;
}

const ACCEPTED = 'image/jpeg,image/png,image/webp,image/gif';
const MAX_SIZE = 5 * 1024 * 1024;

/**
 * The bucket this component writes to.
 *
 * It is the avatar bucket, and it is not a choice the caller makes.
 * The component used to take a `bucket` prop with a "listings" option
 * that nothing used: a listing photo belongs to a bid, so it is
 * uploaded against the bid (`POST /traders/bids/{id}/upload`) and stored
 * by the server where the bid can find it again. A loose "listings"
 * bucket was a second way to file a photo that nothing could later
 * clean up.
 */
const BUCKET = 'avatars';

export function ImageUpload({
  currentImage,
  onUpload,
  onDelete,
  className = '',
}: ImageUploadProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<File | null>(null);
  const uploadRef = useRef<AbortController | null>(null);

  useEffect(() => () => uploadRef.current?.abort(), []);

  const handleFile = useCallback((file: File) => {
    uploadRef.current?.abort();
    uploadRef.current = null;
    setUploading(false);
    setError(null);
    setSuccess(false);
    if (!file.type.startsWith('image/')) {
      setError('Please select an image file');
      return;
    }
    if (file.size > MAX_SIZE) {
      setError('Image must be under 5MB');
      return;
    }
    fileRef.current = file;
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result as string);
    reader.readAsDataURL(file);
  }, []);

  const handleUpload = useCallback(async () => {
    if (!fileRef.current) return;
    const controller = new AbortController();
    uploadRef.current = controller;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', fileRef.current);
      formData.append('bucket', BUCKET);
      // Same-origin via the /api proxy: the HttpOnly session cookie travels
      // with the request. A direct cross-origin fetch to the backend would
      // NOT carry the cookie (it belongs to the frontend origin), so auth
      // would fail in production. In development the proxy forwards to the
      // backend origin from NEXT_PUBLIC_API_URL; the deployed Worker proxy
      // forwards it the same way.
      const res = await fetch('/api/upload/image', {
        method: 'POST',
        body: formData,
        credentials: 'include',
        signal: controller.signal,
      });
      if (!res.ok) {
        // The body may not be JSON at all (a proxy error page, a gateway
        // timeout), so it is read as text first and only then parsed.
        const raw = await res.text();
        let parsed: unknown = raw;
        try {
          parsed = JSON.parse(raw);
        } catch {
          // Not JSON - the raw text is the message.
        }
        throw new Error(describeApiFailure(parsed, res.status, "Upload failed"));
      }
      const data = await res.json();
      onUpload(data.url);
      setPreview(null);
      fileRef.current = null;
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setError(err?.message || 'Upload failed');
    } finally {
      if (uploadRef.current === controller) {
        uploadRef.current = null;
        setUploading(false);
      }
    }
  }, [onUpload]);

  const handleCancelUpload = useCallback(() => {
    uploadRef.current?.abort();
    uploadRef.current = null;
    setUploading(false);
    setError(null);
  }, []);

  const handleDelete = useCallback(async () => {
    if (onDelete) {
      onDelete();
      setPreview(null);
      fileRef.current = null;
      setSuccess(false);
    }
  }, [onDelete]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const displayImage = preview || currentImage;

  return (
    <div className={className}>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        className="hidden"
        aria-label="Upload image"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />

      <div className="relative group">
        <div
          className={`w-24 h-24 rounded-full overflow-hidden border-2 ${
            dragOver ? 'border-primary border-dashed' : 'border-border'
          } cursor-pointer transition-opacity hover:opacity-80`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click(); }}
        >
          {displayImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- displayImage is either an ephemeral FileReader data: URL or an arbitrary stored URL not guaranteed to be in images.remotePatterns; next/image would hard-throw on the latter
            <img src={displayImage} alt="Avatar" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-muted flex items-center justify-center">
              <ImagePlus className="w-8 h-8 text-muted-foreground/40" />
            </div>
          )}
        </div>
        {displayImage && !preview && (
          <button
            onClick={handleDelete}
            aria-label="Remove avatar"
            className="absolute -top-1 -right-1 w-6 h-6 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {error && !preview && (
        <p className="text-xs text-destructive mt-2" role="alert">{error}</p>
      )}

      {success && (
        <p className="text-xs text-brand-text mt-2 flex items-center gap-1" role="status">
          <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Uploaded successfully
        </p>
      )}

      {preview && (uploading || error) && (
        <div className="mt-3 w-full max-w-sm">
          <TransferPanel
            kind="uploading"
            state={error ? 'error' : 'active'}
            title={error ? 'Upload failed' : 'Uploading avatar'}
            description={
              error ??
              'Keep this page open until your photo finishes uploading.'
            }
            progressLabel={error ? undefined : 'Uploading avatar'}
            onCancel={error ? undefined : handleCancelUpload}
            onRetry={error ? handleUpload : undefined}
          />
        </div>
      )}

      {preview && !uploading && !error && (
        <div className="flex items-center gap-2 mt-3">
          <button
            onClick={handleUpload}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-bold hover:bg-brand-700 transition-colors"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Upload
          </button>
          <button
            onClick={() => { setPreview(null); fileRef.current = null; setError(null); }}
            className="px-4 py-2 bg-muted text-foreground rounded-lg text-sm font-bold hover:bg-muted/80 transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
