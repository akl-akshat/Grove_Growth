/**
 * components/ui/ImageUpload.tsx
 *
 * Reusable drag-and-drop image upload widget for campaign/task images.
 *
 * Validates:
 *   - File type: JPG / JPEG / PNG / WEBP only
 *   - File size: max 5 MB
 *   - On success: uploads to campaign-images bucket, returns public URL
 *
 * Props:
 *   value      — current image URL (used to show preview on edit)
 *   onChange   — called with the permanent public URL after upload
 *   folder     — bucket sub-folder, e.g. "campaigns" or "tasks"
 *   label      — field label (default: "Image")
 *   disabled   — disables the picker
 */

"use client";

import { useState, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabase";

// ── Constants ────────────────────────────────────────────────────────────────

const BUCKET = "campaign-images";
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const ALLOWED_LABEL = "JPG, PNG or WEBP — max 5 MB";

// ── Helpers ──────────────────────────────────────────────────────────────────

function getPublicUrl(path: string): string {
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

function validate(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return `Invalid file type "${file.type}". Only ${ALLOWED_LABEL} are allowed.`;
  }
  if (file.size > MAX_BYTES) {
    return `File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum size is 5 MB.`;
  }
  return null;
}

// ── Component ────────────────────────────────────────────────────────────────

interface ImageUploadProps {
  value?: string | null;
  onChange: (url: string) => void;
  onClear?: () => void;
  folder?: string;
  label?: string;
  disabled?: boolean;
}

export default function ImageUpload({
  value,
  onChange,
  onClear,
  folder = "misc",
  label = "Image",
  disabled = false,
}: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(value ?? null);
  const [drag, setDrag] = useState(false);

  const handleFile = useCallback(
    async (file: File) => {
      setError(null);

      // Client-side validation
      const validationError = validate(file);
      if (validationError) {
        setError(validationError);
        return;
      }

      // Show local preview immediately
      const localUrl = URL.createObjectURL(file);
      setPreview(localUrl);
      setUploading(true);

      try {
        // Unique path: folder/timestamp-randomhex.ext
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
        const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const path = `${folder}/${fileName}`;

        const { error: uploadErr } = await supabase.storage
          .from(BUCKET)
          .upload(path, file, { upsert: false, contentType: file.type });

        if (uploadErr) {
          setError(`Upload failed: ${uploadErr.message}`);
          setPreview(value ?? null); // revert preview
          return;
        }

        const publicUrl = getPublicUrl(path);
        setPreview(publicUrl);
        onChange(publicUrl);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unexpected upload error");
        setPreview(value ?? null);
      } finally {
        setUploading(false);
      }
    },
    [folder, onChange, value]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    if (disabled || uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleClear = () => {
    setPreview(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
    onClear?.();
  };

  return (
    <div className="space-y-3">
      <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">{label}</p>

      {/* Drop Zone */}
      <div
        className={`relative rounded-2xl border-2 border-dashed transition-all duration-200 overflow-hidden ${
          drag
            ? "border-primary bg-primary/5 scale-[1.01]"
            : disabled
            ? "border-[#222222] bg-[#0a0a0a] opacity-50 cursor-not-allowed"
            : "border-[#333333] bg-[#0a0a0a] hover:border-[#555555] cursor-pointer"
        }`}
        style={{ minHeight: "160px" }}
        onClick={() => !disabled && !uploading && inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={handleDrop}
      >
        {/* Preview */}
        {preview ? (
          <div className="relative group">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview}
              alt="Uploaded preview"
              className="w-full h-48 object-cover"
              onError={() => setPreview(null)} // graceful fallback if URL is bad
            />
            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
              {!disabled && (
                <>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}
                    className="px-4 py-2 bg-primary text-black text-xs font-bold rounded-lg uppercase tracking-wider hover:brightness-110 transition-all"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleClear(); }}
                    className="px-4 py-2 bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-bold rounded-lg uppercase tracking-wider hover:bg-rose-500/30 transition-all"
                  >
                    Remove
                  </button>
                </>
              )}
            </div>
          </div>
        ) : uploading ? (
          /* Upload in progress */
          <div className="flex flex-col items-center justify-center h-40 gap-3">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-slate-400 font-label uppercase tracking-widest">Uploading...</p>
          </div>
        ) : (
          /* Empty state */
          <div className="flex flex-col items-center justify-center h-40 gap-3 px-6 text-center">
            <div className="size-14 rounded-2xl bg-primary/5 border border-primary/20 flex items-center justify-center">
              <span className="material-symbols-outlined text-primary text-3xl">image</span>
            </div>
            <div>
              <p className="text-sm font-bold text-white">
                {drag ? "Drop it!" : "Drop image here"}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{ALLOWED_LABEL}</p>
            </div>
            <span className="px-5 py-1.5 bg-[#1a1a1a] border border-[#333333] rounded-full text-xs font-bold font-label uppercase tracking-wider text-slate-300 hover:border-primary hover:text-primary transition-colors">
              Browse
            </span>
          </div>
        )}
      </div>

      {/* Error message */}
      {error && (
        <div className="flex items-start gap-2 bg-rose-500/10 border border-rose-500/20 rounded-xl px-4 py-3">
          <span className="material-symbols-outlined text-rose-400 text-base flex-shrink-0 mt-0.5">error</span>
          <p className="text-rose-400 text-xs">{error}</p>
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        className="hidden"
        onChange={handleInputChange}
        disabled={disabled || uploading}
      />
    </div>
  );
}
