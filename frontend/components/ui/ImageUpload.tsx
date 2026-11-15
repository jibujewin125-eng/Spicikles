'use client';
import { useState, useRef, useCallback } from 'react';
import { Upload, X, Loader2, ImagePlus, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';

interface ImageUploadProps {
  bucket: 'avatars' | 'listings';
  currentImage?: string | null;
  onUpload: (url: string) => void;
  onDelete?: () => void;
  variant?: 'avatar' | 'listing';
  className?: string;
}

const ACCEPTED = 'image/jpeg,image/png,image/webp,image/gif';
const MAX_SIZE = 5 * 1024 * 1024;

/**
 * The server's answer, in a form a person can act on.
 *
 * The API answers with three different shapes for `detail`: a plain
 * string (the global handler), an object with `detail` and `code` (the
 * upload routes), or a list (a 422 validation error). Anything that is
 * not JSON at all - a proxy error page, a gateway timeout - used to be
 * reported as a bare "Upload failed", which says nothing about what to
 * do next.
 */
function describeFailure(body: unknown, status: number): string {
  if (body && typeof body === 'object') {
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
      const inner = (detail as { detail?: unknown; code?: unknown });
      if (typeof inner.detail === 'string' && inner.detail.trim()) return inner.detail;
      if (typeof inner.code === 'string' && inner.code.trim()) return inner.code;
    }
    if (Array.isArray(detail) && detail.length) {
      return detail
        .map((d) => (d && typeof d === 'object' ? String((d as { msg?: unknown }).msg ?? '') : ''))
        .filter(Boolean)
        .join('; ');
    }
  }
  if (typeof body === 'string') {
    const text = body.trim();
    // A proxy error page is not a message - the status is the useful part.
    if (text && !text.startsWith('<')) return text.slice(0, 200);
  }
  return `Upload failed (HTTP ${status})`;
}

export function ImageUpload({
  bucket,
  currentImage,
  onUpload,
  onDelete,
  variant = 'listing',
  className = '',
}: ImageUploadProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<File | null>(null);

  const isAvatar = variant === 'avatar';

  const handleFile = useCallback((file: File) => {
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
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', fileRef.current);
      formData.append('bucket', bucket);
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
        throw new Error(describeFailure(parsed, res.status));
      }
      const data = await res.json();
      onUpload(data.url);
      setPreview(null);
      fileRef.current = null;
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      setError(err?.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }, [bucket, onUpload]);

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

      {isAvatar ? (
        <div className="relative group">
          <div
            className={`w-24 h-24 rounded-full overflow-hidden border-2 ${
              dragOver ? 'border-primary border-dashed' : 'border-border'
            } cursor-pointer transition-all hover:opacity-80`}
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
      ) : (
        <div
          className={`relative rounded-xl overflow-hidden border-2 ${
            dragOver ? 'border-primary border-dashed' : 'border-border border-dashed'
          } cursor-pointer transition-all hover:border-primary/50`}
          onClick={() => !displayImage && inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !displayImage) inputRef.current?.click(); }}
        >
          {displayImage ? (
            <div className="relative aspect-video">
              {/* eslint-disable-next-line @next/next/no-img-element -- same reasoning as the avatar preview above */}
              <img src={displayImage} alt="Upload" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                <button
                  onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}
                  className="px-3 py-1.5 bg-card rounded-lg text-xs font-bold"
                >
                  Replace
                </button>
                {onDelete && (
                  <button
                    onClick={(e) => { e.stopPropagation(); handleDelete(); }}
                    className="px-3 py-1.5 bg-destructive text-destructive-foreground rounded-lg text-xs font-bold"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="aspect-video flex flex-col items-center justify-center gap-3 bg-muted/30">
              <Upload className="w-8 h-8 text-muted-foreground/40" />
              <div className="text-center">
                <p className="text-sm font-semibold text-foreground">Click or drag to upload</p>
                <p className="text-xs text-muted-foreground mt-1">JPEG, PNG, WebP up to 5MB</p>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="text-xs text-destructive mt-2" role="alert">{error}</p>
      )}

      {success && (
        <p className="text-xs text-green-500 mt-2 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" /> Uploaded successfully
        </p>
      )}

      {preview && (
        <div className="flex items-center gap-2 mt-3">
          <button
            onClick={handleUpload}
            disabled={uploading}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-bold hover:bg-brand-700 transition-colors disabled:opacity-50"
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                Upload
              </>
            )}
          </button>
          <button
            onClick={() => { setPreview(null); fileRef.current = null; setError(null); }}
            disabled={uploading}
            className="px-4 py-2 bg-muted text-foreground rounded-lg text-sm font-bold hover:bg-muted/80 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
