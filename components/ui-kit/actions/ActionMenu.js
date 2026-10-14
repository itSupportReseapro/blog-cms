// components/ui-kit/actions/ActionMenu.js
'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export default function ActionMenu({ label = 'Actions', actions = [], align = 'left', row }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, openUpwards: false, alignRight: false });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const availableActions = actions.filter((action) => {
    if (typeof action.condition !== 'function') return true;
    return action.condition(row);
  });

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpwards = spaceBelow < 240 && rect.top > 240;

    const alignRight = align === 'right' || rect.left > window.innerWidth - 220;

    setCoords({
      top: openUpwards ? rect.top - 4 : rect.bottom + 4,
      left: alignRight ? rect.right : rect.left,
      openUpwards,
      alignRight,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    function handleOutsideClick(event) {
      if (
        triggerRef.current?.contains(event.target) ||
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleScrollOrResize() {
      setOpen(false);
    }

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, align]);

  if (!availableActions.length) return null;

  function run(action) {
    if (action.disabled) return;
    setOpen(false);
    if (typeof action.onClick === 'function') {
      action.onClick(row);
    }
  }

  function handleTriggerKeyDown(event) {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
    }
  }

  function handleMenuKeyDown(event) {
    const menuItems = [...(menuRef.current?.querySelectorAll('.menuItem:not([disabled])') || [])];
    const currentIndex = document.activeElement ? menuItems.indexOf(document.activeElement) : -1;
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const nextIndex =
        event.key === 'ArrowDown'
          ? (currentIndex + 1) % menuItems.length
          : (currentIndex - 1 + menuItems.length) % menuItems.length;
      menuItems[nextIndex]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      menuItems[event.key === 'Home' ? 0 : menuItems.length - 1]?.focus();
    }
  }

  return (
    <div className={`rowMenu actionMenu ${align === 'right' ? 'alignRight' : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className="menuTrigger"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((current) => !current);
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="verticalDots" aria-hidden="true">⋮</span>
      </button>

      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              className="rowMenuPortalList"
              role="menu"
              style={{
                position: 'fixed',
                top: coords.openUpwards ? 'auto' : `${coords.top}px`,
                bottom: coords.openUpwards ? `${window.innerHeight - coords.top}px` : 'auto',
                left: coords.alignRight ? 'auto' : `${coords.left}px`,
                right: coords.alignRight ? `${window.innerWidth - coords.left}px` : 'auto',
                zIndex: 9999999,
              }}
              onKeyDown={handleMenuKeyDown}
              onClick={(e) => e.stopPropagation()}
            >
              {availableActions.map((action, index) => {
                const actionKey = action.id || action.key || `${action.label}-${index}`;
                const isDanger = action.tone === 'danger' || action.key === 'delete';

                return (
                  <button
                    type="button"
                    role="menuitem"
                    key={actionKey}
                    className={`menuItem ${isDanger ? 'dangerMenuItem' : ''} ${action.active ? 'activeMenuItem' : ''}`.trim()}
                    disabled={action.disabled}
                    title={action.title || (action.disabled ? action.disabledReason : '')}
                    onClick={(e) => {
                      e.stopPropagation();
                      run(action);
                    }}
                  >
                    <span>{action.label}</span>
                  </button>
                );
              })}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
