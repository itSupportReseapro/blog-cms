// components/ui-kit/actions/Button.js
import React from 'react';
import addIcon from '@/assets/icons/add-icon.svg';
import editWhiteIcon from '@/assets/icons/edit.svg';
import copyWhiteIcon from '@/assets/icons/copy-btn.svg';

export default function Button({
  variant = 'primary',
  children,
  className = '',
  fullWidth = false,
  type,
  label,
  backIcon = false,
  showLabel = false,
  ...props
}) {
  const isAdd = variant === 'add';
  const isEdit = variant === 'edit';
  const isCopy = variant === 'copy';
  const isSave = variant === 'save';
  const iconLabel = label ?? (isCopy ? 'Copy' : isEdit ? 'Edit' : isSave ? 'Save Changes' : 'Add');
  const isCancel = variant === 'cancelDelete' || variant === 'cancelUpdate';
  const isNative = variant === 'native';

  const variantClass = isNative
    ? ''
    : isAdd
      ? (showLabel ? 'primaryBtn' : 'addButton')
      : isSave
        ? 'primaryBtn saveButton'
        : (isEdit || isCopy) && showLabel
          ? 'primaryBtn'
          : isEdit
            ? 'secondaryBtn editBtn'
            : isCopy
              ? 'secondaryBtn copyBtn'
              : isCancel
                ? `cancelBtn ${variant === 'cancelUpdate' ? 'cancelBtnUpdate' : 'cancelBtnDelete'}`
                : variant === 'iconAction'
                  ? 'iconActionBtn'
                  : `${variant}Btn`;

  const hasText = isCancel || React.Children.toArray(children).some(
    (child) => typeof child === 'number' || (typeof child === 'string' && child.trim())
  );

  const isTextAction = !isAdd && !isEdit && !isCopy && !isSave && hasText && (
    ['primary', 'secondary', 'danger', 'ghost', 'mini', 'cancelDelete', 'cancelUpdate', 'text'].includes(variant)
    || (isNative && /(?:^|\s)(?:primaryBtn|secondaryBtn|dangerBtn|ghostBtn|miniBtn|cancelBtn|authSubmitBtn)(?:\s|$)/.test(className || ''))
  );

  const isAddTextAction = isTextAction && React.Children.toArray(children).some(
    (child) => typeof child === 'string' && /^\s*\+?\s*Add\b/i.test(child)
  );

  const rawClasses = isNative && !fullWidth && !isTextAction
    ? (className || '')
    : [
        variantClass,
        isTextAction ? 'textButton' : '',
        isAddTextAction ? 'addTextButton' : '',
        fullWidth ? 'fullWidthBtn' : '',
        className,
      ].filter(Boolean).join(' ');

  const classes = Array.from(new Set(rawClasses.split(/\s+/).filter(Boolean))).join(' ');

  const addIconSrc = typeof addIcon === 'string' ? addIcon : addIcon?.src;
  const editIconSrc = typeof editWhiteIcon === 'string' ? editWhiteIcon : editWhiteIcon?.src;
  const copyIconSrc = typeof copyWhiteIcon === 'string' ? copyWhiteIcon : copyWhiteIcon?.src;

  return (
    <button
      type={type === undefined && !isNative && !isCancel ? 'button' : type}
      className={classes}
      {...(isAdd ? { 'aria-label': iconLabel, title: iconLabel } : {})}
      {...(isEdit || isCopy ? { 'aria-label': iconLabel, title: iconLabel } : {})}
      {...(isEdit || isCopy || isSave ? { 'aria-label': iconLabel, title: iconLabel } : {})}
      {...props}
    >
      {backIcon && (
        <svg
          className="backButtonIcon"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
          style={{ flexShrink: 0, verticalAlign: 'middle' }}
        >
          <path d="m12 5-7 7 7 7M5 12h14" />
        </svg>
      )}
      {isAdd ? (
        showLabel ? (
          <>
            <img className="addButtonIcon" src={addIconSrc} alt="" aria-hidden="true" />
            <span>{children ?? iconLabel}</span>
          </>
        ) : (
          <svg className="addButtonIcon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        )
      ) : isSave ? (
        <>
          <span>Save</span>
        </>
      ) : isEdit ? (
        <>
          {showLabel ? (
            <img className="buttonIcon editButtonIcon" src={editIconSrc} alt="" aria-hidden="true" />
          ) : (
            <svg className="buttonIcon editButtonIcon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 19l4-1 9-9-3-3-9 9-1 4z" />
              <path d="M14 6l3 3" />
            </svg>
          )}
          {showLabel ? <span>{children ?? iconLabel}</span> : null}
        </>
      ) : isCopy ? (
        <>
          {showLabel ? (
            <img className="buttonIcon copyButtonIcon" src={copyIconSrc} alt="" aria-hidden="true" />
          ) : (
            <svg className="buttonIcon copyButtonIcon" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="8" y="8" width="11" height="11" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1" />
            </svg>
          )}
          {showLabel ? <span>{children ?? iconLabel}</span> : null}
        </>
      ) : isCancel && children === undefined ? 'Cancel' : children}
    </button>
  );
}
