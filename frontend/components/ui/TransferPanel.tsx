import { Button } from "./button";
import { StatusScreen } from "./StatusScreen";

export type TransferKind = "uploading" | "downloading";
export type TransferState = "active" | "success" | "error";

export interface TransferPanelProps {
  kind: TransferKind;
  state?: TransferState;
  title?: string;
  description?: string;
  /** 0–100 when the API reports progress; omit for honest indeterminate. */
  progress?: number;
  progressLabel?: string;
  onCancel?: () => void;
  onRetry?: () => void;
  onDone?: () => void;
  className?: string;
}

/**
 * In-context upload/download feedback.
 *
 * It intentionally does not invent a percentage: `fetch` cannot report upload
 * progress, so callers omit `progress` and the bar stays indeterminate until
 * the operation actually completes.
 */
export function TransferPanel({
  kind,
  state = "active",
  title,
  description,
  progress,
  progressLabel,
  onCancel,
  onRetry,
  onDone,
  className,
}: TransferPanelProps) {
  const isUpload = kind === "uploading";
  const failed = state === "error";
  const complete = state === "success";

  const defaultTitle = failed
    ? isUpload
      ? "Upload failed"
      : "Download failed"
    : complete
      ? isUpload
        ? "Upload complete"
        : "Download ready"
      : isUpload
        ? "Uploading"
        : "Preparing download";

  const defaultDescription = failed
    ? "Nothing was lost. Check your connection, then try again."
    : complete
      ? isUpload
        ? "Your file was saved to your account."
        : "Your file has been saved to your device."
      : isUpload
        ? "Keep this page open until the upload finishes."
        : "This should only take a moment.";

  return (
    <StatusScreen
      panel
      kind={failed ? "error" : kind}
      title={title ?? defaultTitle}
      description={description ?? defaultDescription}
      progress={progress}
      progressLabel={progressLabel}
      showProgress={!complete && !failed}
      className={className}
      primaryAction={
        failed && onRetry ? (
          <Button type="button" size="lg" onClick={onRetry}>
            Try again
          </Button>
        ) : complete && onDone ? (
          <Button type="button" size="lg" onClick={onDone}>
            Done
          </Button>
        ) : undefined
      }
      secondaryAction={
        state === "active" && onCancel ? (
          <Button type="button" size="lg" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        ) : undefined
      }
    />
  );
}
