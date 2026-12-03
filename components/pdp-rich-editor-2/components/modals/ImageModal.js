// ImageModal.js
import React, { useEffect, useState } from "react";
import { imageFileFromUrl } from "@/lib/image-import";

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

export function validateImage(file) {
  if (!file) throw new Error("No file selected");
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error("Unsupported image format. Please select JPEG, PNG, WebP, or GIF.");
  }
  if (!file.size) {
    throw new Error("The selected image is empty.");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Image must be smaller than 10 MB.");
  }
}

export default function ImageModal({ open, image, onClose, onSubmit, onUploadImage }) {
  const [tab, setTab] = useState("file"); // "file" | "url"
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [width, setWidth] = useState(780);
  const [align, setAlign] = useState("center");
  const [wrap, setWrap] = useState("break-text");

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const isEditing = Boolean(image?.editingId);

  useEffect(() => {
    if (!open) return;
    setTab(isEditing || image?.source === "url" ? "url" : "file");
    setFile(null);
    setUrl(isEditing ? image?.src || "" : "");
    setAlt(image?.alt || "");
    setCaption(image?.caption || "");
    setWidth(image?.width || 780);
    setAlign(image?.align || "center");
    setWrap(image?.wrap || "break-text");
    setUploading(false);
    setError("");
  }, [open, image?.editingId]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      let src = isEditing ? image?.src || "" : "";
      let uploaded = null;
      if (!isEditing && tab === "file" && file) {
        validateImage(file);
        setUploading(true);
        if (typeof onUploadImage === "function") {
          uploaded = await onUploadImage(file);
        } else {
          uploaded = { src: URL.createObjectURL(file), width: 780 };
        }
        src = uploaded?.src || "";
      } else if (!isEditing && tab === "file") {
        setError("Please choose an image file to upload.");
        return;
      } else if (!isEditing) {
        src = url.trim();
        if (typeof onUploadImage === "function") {
          setUploading(true);
          const remoteFile = await imageFileFromUrl(src);
          validateImage(remoteFile);
          uploaded = await onUploadImage(remoteFile);
          src = uploaded?.src || "";
        }
      } else if (typeof onUploadImage === "function" && /^https?:\/\//i.test(src)) {
        setUploading(true);
        const remoteFile = await imageFileFromUrl(src);
        validateImage(remoteFile);
        uploaded = await onUploadImage(remoteFile);
        src = uploaded?.src || "";
      }

      if (!src) {
        setError(tab === "url" ? "Please enter a valid image URL." : "Image source is missing.");
        return;
      }

      onSubmit({
        ...(!isEditing && uploaded?.id ? { id: uploaded.id } : {}),
        src,
        alt,
        caption,
        width: isEditing
          ? Math.min(1600, Math.max(80, Number(width) || 780))
          : Math.max(780, Number(width) || uploaded?.width || 780),
        align,
        wrap,
      });

      if (!isEditing) resetForm();
      onClose();
    } catch (err) {
      setError(err.message || "Failed to process image.");
    } finally {
      setUploading(false);
    }
  };

  const resetForm = () => {
    setFile(null);
    setUrl("");
    setAlt("");
    setCaption("");
    setWidth(780);
    setAlign("center");
    setWrap("break-text");
    setError("");
  };

  return (
    <div className="re-modal-overlay" onClick={isEditing ? undefined : onClose}>
      <div className="re-modal re-modal--image" onClick={(e) => e.stopPropagation()}>
        <div className="re-modal__header">
        <h3>{isEditing ? "Edit Image" : "Insert Image"}</h3>
          <button type="button" className="re-modal__close" onClick={onClose}>
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="re-modal__body">
            {error && <div className="re-modal__error">{error}</div>}

            {!isEditing && (
              <>
                <div className="re-modal__tabs">
                  <button
                    type="button"
                    className={["re-modal__tab", tab === "file" ? "is-active" : ""].filter(Boolean).join(" ")}
                    onClick={() => setTab("file")}
                  >
                    Upload File
                  </button>
                  <button
                    type="button"
                    className={["re-modal__tab", tab === "url" ? "is-active" : ""].filter(Boolean).join(" ")}
                    onClick={() => setTab("url")}
                  >
                    Image URL
                  </button>
                </div>

                {tab === "file" ? (
                  <div className="re-form-group" key="image-file-source">
                    <label>Choose File (Max 10MB)</label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={(e) => {
                        const selected = e.target.files?.[0];
                        if (selected) {
                          setFile(selected);
                          setError("");
                        }
                      }}
                    />
                    {file && <span className="re-form-hint">{file.name} ({Math.round(file.size / 1024)} KB)</span>}
                  </div>
                ) : (
                  <div className="re-form-group" key="image-url-source">
                    <label>Image URL</label>
                    <input
                      type="url"
                      placeholder="https://example.com/image.png"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                    />
                    {typeof onUploadImage === "function" && <span className="re-form-hint">The image will be saved in this article&apos;s repository. If the host blocks importing it, upload the image file instead.</span>}
                  </div>
                )}
              </>
            )}

            <div className="re-form-group">
              <label>Alternative Text (Alt)</label>
              <input
                type="text"
                placeholder="Description for accessibility"
                value={alt}
                onChange={(e) => setAlt(e.target.value)}
              />
            </div>

            <div className="re-form-group">
              <label>Caption</label>
              <input
                type="text"
                placeholder="Figure caption text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
              />
            </div>

            <div className="re-form-row">
              <div className="re-form-group re-form-group--half">
                <label>Width (px)</label>
                <input
                  type="number"
                  min="80"
                  max="1600"
                  value={width}
                  onChange={(e) => setWidth(e.target.value)}
                />
              </div>

              <div className="re-form-group re-form-group--half">
                <label>Alignment</label>
                <select value={align} onChange={(e) => setAlign(e.target.value)}>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>
            </div>
          </div>

          <div className="re-modal__footer">
            {!isEditing && (
              <button type="button" className="re-btn re-btn--secondary" onClick={onClose}>
                Cancel
              </button>
            )}
            <button type="submit" className="re-btn re-btn--primary" disabled={uploading}>
              {uploading ? "Uploading..." : isEditing ? "Update Image" : "Insert Image"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
