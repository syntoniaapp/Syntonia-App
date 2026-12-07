import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { PropertyGalleryItem } from '../../types/syntonia';
import { VALIDATION_CONFIG } from '../../config/validationConfig';
import { processAndUploadImage } from '../../services/mediaService';
import { FieldError } from './ValidationMessage';

interface PropertyImageManagerProps {
  images: PropertyGalleryItem[];
  onChange: (nextImages: PropertyGalleryItem[]) => void;
  error?: string;
  onClearError?: () => void;
  onLoadSamplePhotos?: () => void;
}

export const PropertyImageManager: React.FC<PropertyImageManagerProps> = ({
  images,
  onChange,
  error,
  onClearError,
  onLoadSamplePhotos,
}) => {
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  const maxCount = VALIDATION_CONFIG.media.propertyImage.maxCount;
  const displayError = uploadError || error;

  const handleAddFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError('');
    onClearError?.();

    const availableSlots = maxCount - images.length;
    if (availableSlots <= 0) {
      setUploadError(`You can upload up to ${maxCount} property photographs.`);
      return;
    }

    const files = Array.from(fileList);
    if (files.length > availableSlots) {
      setUploadError(
        `Only ${availableSlots} more ${availableSlots === 1 ? 'photo' : 'photos'} can be added (maximum ${maxCount}).`
      );
    }

    const toProcess = files.slice(0, availableSlots);
    setUploading(true);
    setUploadProgress(5);

    const added: PropertyGalleryItem[] = [];
    const failures: string[] = [];

    for (let idx = 0; idx < toProcess.length; idx += 1) {
      const file = toProcess[idx];
      try {
        const result = await processAndUploadImage(file, 'property-image', (pct) => {
          const base = (idx / toProcess.length) * 100;
          const share = pct / toProcess.length;
          setUploadProgress(Math.min(100, Math.round(base + share)));
        });
        added.push({
          id: `prop-img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url: result.url,
          caption: file.name.replace(/\.[^.]+$/, '') || 'Property photograph',
        });
      } catch (err: any) {
        failures.push(err?.message || `Could not upload ${file.name}.`);
      }
    }

    if (added.length > 0) {
      onChange([...images, ...added]);
    }
    if (failures.length > 0) {
      setUploadError(failures[0]);
    }

    setUploading(false);
    setUploadProgress(0);
    if (addInputRef.current) addInputRef.current.value = '';
  };

  const handleReplaceFile = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || replacingIndex === null) return;
    const file = fileList[0];
    setUploadError('');
    onClearError?.();
    setUploading(true);
    setUploadProgress(10);

    try {
      const result = await processAndUploadImage(file, 'property-image', setUploadProgress);
      const updated = images.map((item, idx) =>
        idx === replacingIndex
          ? {
              ...item,
              url: result.url,
              svgVariant: undefined,
              caption: file.name.replace(/\.[^.]+$/, '') || item.caption,
            }
          : item
      );
      onChange(updated);
    } catch (err: any) {
      setUploadError(err?.message || 'Could not replace selected photograph.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setReplacingIndex(null);
      if (replaceInputRef.current) replaceInputRef.current.value = '';
    }
  };

  const moveImage = (fromIndex: number, direction: -1 | 1) => {
    const toIndex = fromIndex + direction;
    if (toIndex < 0 || toIndex >= images.length) return;
    const copy = [...images];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    onChange(copy);
    onClearError?.();
  };

  const removeImage = (index: number) => {
    onChange(images.filter((_, idx) => idx !== index));
    setUploadError('');
    onClearError?.();
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={uploading || images.length >= maxCount}
            onClick={() => addInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2F2] bg-[#F6F8FF] px-3.5 py-2 text-[12.5px] font-semibold text-[#0509F9] hover:bg-[#EDF1FF] disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4" />
            Add Photos
          </button>

          {onLoadSamplePhotos && (
            <button
              type="button"
              disabled={uploading}
              onClick={() => {
                setUploadError('');
                onClearError?.();
                onLoadSamplePhotos();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6EAF2] bg-white px-3 py-2 text-[12px] font-semibold text-[#4B5675] hover:bg-[#F8FAFD] disabled:opacity-50"
            >
              Load Sample Gallery
            </button>
          )}
        </div>

        {images.length > 0 && (
          <span className="text-[12px] font-medium text-[#5E6884]">
            {images.length} selected
          </span>
        )}
      </div>

      <input
        ref={addInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => handleAddFiles(e.target.files)}
      />

      <input
        ref={replaceInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleReplaceFile(e.target.files)}
      />

      {uploading && (
        <div className="rounded-xl border border-[#E6EAF2] bg-[#F8FAFD] px-3 py-2.5">
          <div className="flex items-center justify-between text-[12px] font-semibold text-[#0B1238]">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0509F9]" />
              Uploading photographs...
            </span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E3E8F5]">
            <div
              className="h-full rounded-full bg-[#0509F9] transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {images.map((img, idx) => (
            <div
              key={img.id || `${img.url}-${idx}`}
              className="group relative overflow-hidden rounded-xl border border-[#E2E6F2] bg-[#F8FAFD]"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#EEF2FA]">
                {img.url ? (
                  <img
                    src={img.url}
                    alt={img.caption || `Property photo ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] font-semibold text-[#5E6884]">
                    {img.caption || 'Property Visual'}
                  </div>
                )}
              </div>

              {idx === 0 && (
                <span className="absolute left-1.5 top-1.5 rounded-md bg-[#0B1238]/85 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  Cover
                </span>
              )}

              <div className="flex items-center justify-between gap-1 border-t border-[#EAEFF8] bg-white px-1.5 py-1">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    title="Move left"
                    disabled={idx === 0 || uploading}
                    onClick={() => moveImage(idx, -1)}
                    className="rounded p-1 text-[#5E6884] hover:bg-[#F3F6FD] hover:text-[#0B1238] disabled:opacity-30"
                  >
                    <ArrowLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="Move right"
                    disabled={idx === images.length - 1 || uploading}
                    onClick={() => moveImage(idx, 1)}
                    className="rounded p-1 text-[#5E6884] hover:bg-[#F3F6FD] hover:text-[#0B1238] disabled:opacity-30"
                  >
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    title="Replace photo"
                    disabled={uploading}
                    onClick={() => {
                      setReplacingIndex(idx);
                      replaceInputRef.current?.click();
                    }}
                    className="rounded p-1 text-[#0509F9] hover:bg-[#EDF1FF] disabled:opacity-40"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="Remove photo"
                    disabled={uploading}
                    onClick={() => removeImage(idx)}
                    className="rounded p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <FieldError message={displayError} />
    </div>
  );
};
