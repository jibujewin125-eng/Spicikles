'use client';
import { useState, useRef } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { describeApiFailure } from "@/lib/api";
import { X, ChevronDown, Upload } from "lucide-react";

const COMMODITIES = [
  { value: "cardamom", label: "Cardamom" },
  { value: "black_pepper", label: "Black Pepper" },
  { value: "nutmeg", label: "Nutmeg" },
  { value: "turmeric", label: "Turmeric" },
];

interface CreateBidModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (bid: any) => void;
  /**
   * Something the trader should know about a bid that WAS created.
   *
   * A photo that fails to attach does not undo the bid, and it must not
   * be reported as if the whole thing failed: the trader would press
   * "Create Bid" again and end up with two.
   */
  onWarning?: (message: string) => void;
}

export function CreateBidModal({ open, onClose, onCreated, onWarning }: CreateBidModalProps) {
  const [commodity, setCommodity] = useState("cardamom");
  const [price, setPrice] = useState("");
  const [activeUntil, setActiveUntil] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      const reader = new FileReader();
      reader.onload = () => setPreview(reader.result as string);
      reader.readAsDataURL(selected);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const body: any = {
        commodity,
        bid_price_per_kg: parseFloat(price),
      };
      if (activeUntil) {
        const parsed = new Date(activeUntil);
        if (isNaN(parsed.getTime())) {
          setError("Please enter a valid date and time");
          setLoading(false);
          return;
        }
        body.active_until = parsed.toISOString();
      }

      const res = await fetch("/api/traders/bids", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail?.detail || data.detail || `Failed (${res.status})`);
      }

      const bid = await res.json();

      // The bid exists from this point on.
      //
      // A photo that fails to attach is a problem with the photo, not
      // with the bid. It used to be thrown as if the whole submission
      // had failed, which left the trader looking at an error over a
      // form whose bid had in fact been created - and pressing "Create
      // Bid" again made a second one.
      if (file) {
        try {
          const formData = new FormData();
          formData.append("file", file);
          // A listing response carries only its public reference (F-32), so the
          // upload addresses the bid by `public_id`. Addressing it by `id`
          // requested `/bids/undefined/upload`, which 404'd and dropped the
          // image silently.
          const uploadRes = await fetch(`/api/traders/bids/${bid.public_id}/upload`, {
            method: "POST",
            credentials: "include",
            body: formData,
          });
          if (!uploadRes.ok) {
            const raw = await uploadRes.text().catch(() => "");
            let parsed: unknown = raw;
            try {
              parsed = JSON.parse(raw);
            } catch {
              // Not JSON - the raw text is the message.
            }
            throw new Error(
              describeApiFailure(parsed, uploadRes.status, "The photo was not uploaded")
            );
          }
          const updatedBid = await uploadRes.json();
          bid.image_url = updatedBid.image_url;
        } catch (uploadErr: any) {
          const reason = uploadErr?.message || "The photo was not uploaded";
          onWarning?.(`Your bid was created, but the photo was not attached. ${reason}`);
        }
      }

      onCreated(bid);
      onClose();
      setCommodity("cardamom");
      setPrice("");
      setActiveUntil("");
      setFile(null);
      setPreview(null);
    } catch (err: any) {
      setError(err?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-card border border-border rounded-xl shadow-2xl p-6 max-h-[calc(100vh-2rem)] overflow-y-auto animate-in">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-foreground">Create New Bid</h2>
          <button onClick={onClose} className="w-11 h-11 rounded-xl hover:bg-muted/30 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all duration-200 active:scale-90" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="bid-commodity" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Commodity</label>
            <div className="relative">
              <select
                id="bid-commodity"
                value={commodity}
                onChange={e => setCommodity(e.target.value)}
                className="w-full appearance-none px-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground"
              >
                {COMMODITIES.map(c => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            </div>
          </div>

          <div>
            <label htmlFor="bid-price" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Bid Price (₹/kg)</label>
            <input
              id="bid-price"
              type="number"
              value={price}
              onChange={e => setPrice(e.target.value)}
              required
              min="0.01"
              step="0.01"
              placeholder="e.g. 2500"
              className="w-full px-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
            />
          </div>

          <div>
            <label htmlFor="bid-valid-until" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Valid Until (optional)</label>
            <input
              id="bid-valid-until"
              type="datetime-local"
              value={activeUntil}
              onChange={e => setActiveUntil(e.target.value)}
              className="w-full px-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground"
            />
            <p className="text-xs text-muted-foreground mt-1">Defaults to 7 days if not set</p>
          </div>

          <div>
            <label htmlFor="bid-photo" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Product Photo (optional)</label>
            <input
              ref={fileInputRef}
              id="bid-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFileChange}
              className="hidden"
            />
            {preview ? (
              <div className="relative">
                {/* Preview is a FileReader data: URL — next/image serves those
                    as-is, unoptimized. */}
                <Image src={preview} alt="Preview" width={640} height={128} unoptimized className="w-full h-32 object-cover rounded-xl border border-border" />
                <button
                  type="button"
                  onClick={() => { setFile(null); setPreview(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                  className="absolute top-2 right-2 w-9 h-9 rounded-full bg-black/60 flex items-center justify-center text-white hover:bg-black/80 transition-all duration-200 active:scale-90"
                  aria-label="Remove photo"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-6 border-2 border-dashed border-border rounded-xl flex flex-col items-center gap-2 text-muted-foreground hover:border-primary hover:text-primary transition-colors"
              >
                <Upload className="w-5 h-5" />
                <span className="text-sm">Click to upload photo</span>
                <span className="text-xs">JPEG, PNG, WebP or GIF (max 5MB)</span>
              </button>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={loading} disabled={!price}>
              Create Bid
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
