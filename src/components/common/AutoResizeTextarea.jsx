import React, { useEffect, useRef, useState } from 'react';

/**
 * An auto-resizing textarea that dynamically grows/shrinks with content.
 * When maxCollapsedRows is set:
 * - While focused: expands to show all lines entered.
 * - When unfocused/blurred: collapses to single line / maxCollapsedRows (matching line height).
 */
export default function AutoResizeTextarea({
  value = '',
  onChange,
  onFocus,
  onBlur,
  placeholder,
  className = '',
  minRows = 1,
  minHeight = 44,
  maxHeight = 0,
  maxCollapsedRows = 0,
  disabled = false,
  ...props
}) {
  const [isFocused, setIsFocused] = useState(false);
  const textareaRef = useRef(null);

  const resize = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const computedMin = minHeight > 0 ? minHeight : 44;

    if (maxCollapsedRows > 0 && !isFocused) {
      if (maxCollapsedRows === 1) {
        el.style.height = `${computedMin}px`;
      } else {
        const lineHeight = 18;
        const maxCollapseHeight = Math.max(computedMin, maxCollapsedRows * lineHeight + 16);
        el.style.height = `${Math.min(Math.max(el.scrollHeight, computedMin), maxCollapseHeight)}px`;
      }
    } else {
      const targetHeight = Math.max(el.scrollHeight, computedMin);
      if (maxHeight > 0) {
        el.style.height = `${Math.min(targetHeight, maxHeight)}px`;
      } else {
        el.style.height = `${targetHeight}px`;
      }
    }
  };

  useEffect(() => {
    resize();
  }, [value, isFocused, maxCollapsedRows]);

  return (
    <textarea
      ref={textareaRef}
      value={value}
      onFocus={e => {
        setIsFocused(true);
        if (onFocus) onFocus(e);
      }}
      onBlur={e => {
        setIsFocused(false);
        if (onBlur) onBlur(e);
      }}
      onChange={e => {
        if (onChange) onChange(e);
        resize();
      }}
      placeholder={placeholder}
      disabled={disabled}
      rows={minRows}
      title={value ? String(value) : undefined}
      className={`resize-none transition-[height] duration-150 ease-out custom-scrollbar ${
        maxCollapsedRows > 0 && !isFocused ? 'overflow-hidden' : 'overflow-y-auto'
      } ${className}`}
      {...props}
    />
  );
}
