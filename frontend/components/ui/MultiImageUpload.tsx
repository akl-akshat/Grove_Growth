/**
 * components/ui/MultiImageUpload.tsx
 *
 * Multi-image upload widget for task slideshows.
 * - Upload up to MAX_IMAGES images
 * - Shows uploaded thumbnails in a grid with remove (×) buttons
 * - Drag-and-drop or click-to-browse
 * - Validates: JPG / PNG / WEBP, max 5 MB each
 * - Uploads to campaign-images/{folder}/ bucket (public)
 */

"use client";

import { useState, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabase";

// ── Constants ────────────────────────────────────────────────────────────────

const BUCKET       = "campaign-images";
const MAX_BYTES    = 5 * 1024 * 1024;          // 5 MB per image
const MAX_IMAGES   = 6;                          // max slideshow frames
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

function getPublicUrl(path: string): string {
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

function validateFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type))
    return `"${file.name}" is not an allowed format. Use JPG, PNG or WEBP.`;
  if (file.size > MAX_BYTES)
    return `"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB — max is 5 MB.`;
  return null;
}

// ── Component ────────────────────────────────────────────────────────────────

interface MultiImageUploadProps {
  values: string[];                        // current array of public URLs
  onChange: (urls: string[]) => void;      // called whenever list changes
  folder?: string;                         // storage sub-folder (default "tasks")
  label?: string;
  disabled?: boolean;
}

interface UploadSlot {
  url: string;
  uploading: boolean;
  error: string | null;
  preview: string;    // local blob URL while uploading, then permanent URL
}

export default function MultiImageUpload({
  values,
  onChange,
  folder = "tasks",
  label = "Images",
  disabled = false,
}: MultiImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag]   = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Internal slots — each uploaded image becomes one slot
  const [slots, setSlots] = useState<UploadSlot[]>(() =>
    values.map((url) => ({ url, uploading: false, error: null, preview: url }))
  );

  const canAddMore = slots.length < MAX_IMAGES && !disabled;

  // ── Upload a single file ──────────────────────────────────────────────────

  const uploadFile = useCallback(
    async (file: File) => {
      const validErr = validateFile(file);
      if (validErr) { setError(validErr); return; }

      // Optimistic: add a slot immediately with a local preview
      const localPreview = URL.createObjectURL(file);
      const slotId = Date.now() + Math.random();

      setSlots((prev) => [
        ...prev,
        { url: "", uploading: true, error: null, preview: localPreview },
      ]);
      setError(null);

      const ext  = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
      const path = `${folder}/${slotId.toString(36)}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { upsert: false, contentType: file.type });

      if (upErr) {
        // Remove the failed slot
        setSlots((prev) => prev.filter((s) => s.preview !== localPreview));
        setError(`Upload failed: ${upErr.message}`);
        return;
      }

      const publicUrl = getPublicUrl(path);

      setSlots((prev) => {
        const updated = prev.map((s) =>
          s.preview === localPreview
            ? { ...s, url: publicUrl, uploading: false, preview: publicUrl }
            : s
        );
        onChange(updated.map((s) => s.url).filter(Boolean));
        return updated;
      });
    },
    [folder, onChange]
  );

  // ── Handle multiple files from input or drop ──────────────────────────────

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const available = MAX_IMAGES - slots.length;
      if (available <= 0) {
        setError(`Maximum ${MAX_IMAGES} images allowed.`);
        return;
      }
      Array.from(files)
        .slice(0, available)
        .forEach((f) => uploadFile(f));
    },
    [slots.length, uploadFile]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    // Reset so same file can be picked again
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    if (disabled) return;
    handleFiles(e.dataTransfer.files);
  };

  // ── Remove a slot ────────────────────────────────────────────────────────

  const removeSlot = (idx: number) => {
    setSlots((prev) => {
      const updated = prev.filter((_, i) => i !== idx);
      onChange(updated.map((s) => s.url).filter(Boolean));
      return updated;
    });
  };

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">{label}</p>
        <span className="font-label text-[10px] text-slate-600 uppercase tracking-widest">
          {slots.length} / {MAX_IMAGES}
        </span>
      </div>

      {/* Thumbnail grid */}
      {slots.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {slots.map((slot, idx) => (
            <div key={idx} className="relative group rounded-xl overflow-hidden aspect-video bg-[#0a0a0a]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={slot.preview}
                alt={`Image ${idx + 1}`}
                className={`w-full h-full object-cover transition-opacity ${slot.uploading ? "opacity-40" : "opacity-100"}`}
                onError={(e) => { (e.target as HTMLImageElement).src = ""; }}
              />

              {/* Uploading spinner overlay */}
              {slot.uploading && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                </div>
              )}

              {/* Position badge */}
              <div className="absolute top-1.5 left-1.5 bg-black/60 px-1.5 py-0.5 rounded-md text-[9px] font-bold text-slate-300 font-label uppercase">
                {idx + 1}
              </div>

              {/* Remove button */}
              {!slot.uploading && !disabled && (
                <button
                  type="button"
                  onClick={() => removeSlot(idx)}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-rose-500/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-rose-500 text-xs font-bold"
                  title="Remove image"
                >
                  ×
                </button>
              )}
            </div>
          ))}

          {/* Add-more tile */}
          {canAddMore && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="aspect-video rounded-xl border-2 border-dashed border-[#333333] bg-[#0a0a0a] flex flex-col items-center justify-center gap-1 hover:border-primary hover:bg-primary/5 transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-slate-500 text-2xl">add_photo_alternate</span>
              <span className="text-[9px] text-slate-600 font-label uppercase tracking-widest">Add</span>
            </button>
          )}
        </div>
      )}

      {/* Drop zone — shown when no images yet */}
      {slots.length === 0 && (
        <div
          className={`rounded-2xl border-2 border-dashed transition-all duration-200 cursor-pointer ${
            drag
              ? "border-primary bg-primary/5 scale-[1.01]"
              : disabled
              ? "border-[#222222] bg-[#0a0a0a] opacity-50 cursor-not-allowed"
              : "border-[#333333] bg-[#0a0a0a] hover:border-[#555555]"
          }`}
          onClick={() => !disabled && inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); if (!disabled) setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={handleDrop}
        >
          <div className="flex flex-col items-center justify-center h-36 gap-3 px-6 text-center">
            <div className="size-14 rounded-2xl bg-primary/5 border border-primary/20 flex items-center justify-center">
              <span className="material-symbols-outlined text-primary text-3xl">photo_library</span>
            </div>
            <div>
              <p className="text-sm font-bold text-white">
                {drag ? "Drop images!" : "Drop images here"}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">JPG, PNG or WEBP · max 5 MB each · up to {MAX_IMAGES} images</p>
            </div>
            <span className="px-5 py-1.5 bg-[#1a1a1a] border border-[#333333] rounded-full text-xs font-bold font-label uppercase tracking-wider text-slate-300 hover:border-primary hover:text-primary transition-colors">
              Browse
            </span>
          </div>
        </div>
      )}

      {/* Small "add more" drop area when already has images */}
      {slots.length > 0 && canAddMore && (
        <div
          className={`rounded-xl border border-dashed transition-all duration-200 cursor-pointer ${
            drag ? "border-primary bg-primary/5" : "border-[#333333] hover:border-[#555555]"
          }`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={handleDrop}
        >
          <div className="flex items-center justify-center gap-2 py-3 text-slate-500 hover:text-slate-300 transition-colors">
            <span className="material-symbols-outlined text-[16px]">add_photo_alternate</span>
            <span className="text-xs font-label uppercase tracking-widest">Drop more images or click to browse</span>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 bg-rose-500/10 border border-rose-500/20 rounded-xl px-4 py-3">
          <span className="material-symbols-outlined text-rose-400 text-base flex-shrink-0 mt-0.5">error</span>
          <p className="text-rose-400 text-xs">{error}</p>
        </div>
      )}

      {/* Hidden multi-file input */}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={handleInputChange}
        disabled={disabled}
      />
    </div>
  );
}
