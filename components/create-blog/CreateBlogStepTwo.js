"use client";

import { useRef, useState } from "react";
import { RichEditor } from "@/components/pdp-rich-editor-2";
import { htmlToDoc } from "@/components/pdp-rich-editor-2/core/conversion";
import { convertDocxToHtml } from "@/lib/docx-import";

export default function CreateBlogStepTwo({
  contentDoc,
  onDocChange,
  onHtmlChange,
  onDirtyChange,
  onUploadImage,
}) {
  const fileInputRef = useRef(null);
  const [importing, setImporting] = useState(false);

  const importWordFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.docx$/i.test(file.name)) {
      window.addSnackbar?.("Choose a .docx Word document.", "error");
      return;
    }
    if (contentDoc?.content?.some((block) => block.type !== "p" || block.content?.some((run) => run.text?.trim()))) {
      if (!window.confirm("Importing this Word document will replace the current editor content. Continue?")) return;
    }

    setImporting(true);
    try {
      const html = await convertDocxToHtml(file);
      const importedDoc = htmlToDoc(html);
      if (!importedDoc?.content?.length) throw new Error("No readable document content was found.");
      onDocChange(importedDoc);
      onHtmlChange?.(html);
      onDirtyChange?.(true);
      window.addSnackbar?.("Word document imported. Review the content before saving.", "success");
    } catch (error) {
      window.addSnackbar?.(error.message || "Could not import this Word document.", "error");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="step-two">
      <input ref={fileInputRef} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={importWordFile} />
      <RichEditor
        value={contentDoc}
        placeholder="Place your contents here. All formatting can be done from here too!"
        className="cms-rich-editor"
        showFooter
        onChange={onDocChange}
        onHTMLChange={onHtmlChange}
        onDirtyChange={onDirtyChange}
        onUploadImage={onUploadImage}
        onImportWord={() => !importing && fileInputRef.current?.click()}
        warnOnUnsavedChanges={false}
      />
    </div>
  );
}
