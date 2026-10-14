"use client";
import React from "react";
import BaseModal from "@/assets/modals/BaseModal/BaseModal";
import PdpButton from "@/assets/buttons/button";
import "./UnsavedChangesModal.css";

export default function UnsavedChangesModal({
  open,
  onSaveDraft,
  onLeaveWithoutSaving,
  onCancel,
  isSaving = false,
}) {
  if (!open) return null;

  return (
    <BaseModal
      title="⚠️ Unsaved Changes"
      onClose={onCancel}
      className="unsaved-changes-modal"
    >
      <div className="unsaved-modal-content">
        <div className="unsaved-modal-alert">
          <p className="unsaved-modal-warning">
            You have unsaved changes in your article. Leaving now will discard your recent edits.
          </p>
        </div>

        <p className="unsaved-modal-prompt">
          Would you like to save your work as a draft before leaving?
        </p>

        <div className="unsaved-modal-actions">
          <PdpButton
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            disabled={isSaving}
          >
            Stay &amp; Edit
          </PdpButton>

          <PdpButton
            type="button"
            variant="danger"
            size="sm"
            onClick={onLeaveWithoutSaving}
            disabled={isSaving}
          >
            Leave Without Saving
          </PdpButton>

          {onSaveDraft && (
            <PdpButton
              type="button"
              variant="primary"
              size="sm"
              onClick={onSaveDraft}
              disabled={isSaving}
            >
              {isSaving ? "Saving..." : "Save as Draft & Leave"}
            </PdpButton>
          )}
        </div>
      </div>
    </BaseModal>
  );
}
