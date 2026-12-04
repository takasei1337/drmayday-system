import React, { useId, useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';

const selectStyles = `
.base-select-wrapper {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}
.base-select-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  display: flex;
  align-items: center;
  gap: 3px;
}
.base-select-label .required-star {
  color: var(--color-error-fg);
}
.base-select-field-wrap {
  position: relative;
  display: block;
  width: 100%;
}
.base-select {
  width: 100%;
  min-width: 0;
  height: var(--input-height, 40px);
  padding: 0 36px 0 12px;
  font-size: 14px;
  font-family: inherit;
  color: var(--color-text-primary, #0F172A);
  background-color: var(--color-bg-surface, #FFFFFF);
  border: 1px solid var(--color-border-default, #CBD5E1);
  border-radius: var(--radius-input, 6px);
  outline: none;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.base-select-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  min-width: 0;
}
.base-select-text.is-placeholder {
  color: var(--color-text-muted, #94A3B8);
}
.base-select:focus,
.base-select.is-open {
  border-color: var(--color-primary-600, #0D2D6B);
  box-shadow: 0 0 0 1px var(--color-primary-600, #0D2D6B);
}
.base-select.has-error {
  border-color: var(--color-error-fg, #DC2626);
}
.base-select.has-error:focus,
.base-select.has-error.is-open {
  box-shadow: 0 0 0 1px var(--color-error-fg, #DC2626);
}
.base-select:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  background: var(--color-neutral-100, #F1F5F9);
}
.base-select-chevron {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  color: var(--color-icon-muted, #64748B);
  font-size: 16px;
  transition: transform 0.15s ease;
}
.base-select-chevron.is-open {
  transform: translateY(-50%) rotate(180deg);
}
.base-select-menu {
  position: fixed;
  z-index: 100000;
  background: var(--color-bg-surface, #FFFFFF);
  border: 1px solid var(--color-border-default, #E2E8F0);
  border-radius: var(--radius-card, 8px);
  box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08);
  padding: 6px;
  list-style: none;
  margin: 0;
  max-height: 240px;
  overflow-y: auto;
  animation: base-select-fade-in 0.12s cubic-bezier(0.16, 1, 0.3, 1);
  font-family: var(--base-font-family, 'Inter', -apple-system, BlinkMacSystemFont, sans-serif);
}
.base-select-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text-primary, #0F172A);
  background: transparent;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.12s ease, color 0.12s ease;
  font-family: inherit;
}
.base-select-option:hover:not(:disabled) {
  background-color: var(--color-neutral-100, #F1F5F9);
}
.base-select-option.is-selected {
  background-color: #EFF6FF;
  color: var(--base-brand-navy, #0D2D6B);
  font-weight: 600;
}
.base-select-option:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.base-select-helper {
  font-size: 12px;
  color: var(--color-text-muted);
  margin-top: 2px;
}
.base-select-error {
  font-size: 12px;
  color: var(--color-error-fg);
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
}
@keyframes base-select-fade-in {
  from { opacity: 0; transform: translateY(-4px); }
  to   { opacity: 1; transform: translateY(0); }
}
`;

let _selectStylesInjected = false;
function injectSelectStyles() {
  if (_selectStylesInjected || typeof document === 'undefined') return;
  _selectStylesInjected = true;
  const style = document.createElement('style');
  style.textContent = selectStyles;
  document.head.appendChild(style);
}

function extractOptionsFromChildren(children) {
  const result = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === 'option') {
      const val = child.props.value !== undefined ? child.props.value : String(child.props.children ?? '');
      result.push({
        value: val,
        label: child.props.children ?? String(val),
        disabled: Boolean(child.props.disabled),
      });
    } else if (child.props?.children) {
      result.push(...extractOptionsFromChildren(child.props.children));
    }
  });
  return result;
}

export function Select({
  label,
  options,
  children,
  value,
  onChange,
  placeholder = '',
  error,
  disabled = false,
  helperText,
  required = false,
  id,
  name,
  className = '',
  wrapperClassName = '',
  style,
}) {
  injectSelectStyles();
  const autoId = useId();
  const fieldId = id || autoId;
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const normalizedOptions = useMemo(() => {
    if (Array.isArray(options) && options.length > 0) {
      return options.map((opt) =>
        typeof opt === 'object' && opt !== null
          ? { value: opt.value, label: opt.label ?? String(opt.value), disabled: Boolean(opt.disabled) }
          : { value: opt, label: String(opt), disabled: false }
      );
    }
    return extractOptionsFromChildren(children);
  }, [options, children]);

  const selectedOption = normalizedOptions.find((opt) => String(opt.value) === String(value ?? ''));
  const displayLabel = selectedOption ? selectedOption.label : placeholder || 'Chọn một mục...';
  const isPlaceholder = !selectedOption;

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      setOpen(false);
      return;
    }
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpwards = spaceBelow < 248 && spaceAbove > spaceBelow;
    const menuWidth = Math.max(rect.width, 120);
    let left = rect.left;
    if (left + menuWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - menuWidth - 8);
    }
    setCoords({
      left,
      width: menuWidth,
      top: openUpwards ? undefined : rect.bottom + 4,
      bottom: openUpwards ? window.innerHeight - rect.top + 4 : undefined,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleOutside = (e) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target) &&
        menuRef.current &&
        !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleScroll = (e) => {
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      updatePosition();
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, updatePosition]);

  const handleSelect = (opt) => {
    if (opt.disabled) return;
    setOpen(false);
    onChange?.({ target: { value: opt.value, name: name || '' } });
  };

  return (
    <div className={`base-select-wrapper ${wrapperClassName}`}>
      {label && (
        <label htmlFor={fieldId} className="base-select-label">
          {label}
          {required && <span className="required-star">*</span>}
        </label>
      )}

      <div className="base-select-field-wrap">
        <button
          ref={triggerRef}
          id={fieldId}
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen((prev) => !prev)}
          className={`base-select ${open ? 'is-open' : ''} ${error ? 'has-error' : ''} ${className}`}
          style={style}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-invalid={!!error}
          aria-describedby={error ? `${fieldId}-error` : helperText ? `${fieldId}-helper` : undefined}
        >
          <span className={`base-select-text ${isPlaceholder ? 'is-placeholder' : ''}`}>
            {displayLabel}
          </span>
        </button>
        <span className={`base-select-chevron ${open ? 'is-open' : ''}`}>
          <span className="isax icon-arrow-down-1"></span>
        </span>
      </div>

      {open &&
        coords &&
        createPortal(
          <ul
            ref={menuRef}
            role="listbox"
            className="base-select-menu"
            style={{
              top: coords.top !== undefined ? `${coords.top}px` : 'auto',
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : 'auto',
              left: `${coords.left}px`,
              width: `${coords.width}px`,
            }}
          >
            {normalizedOptions.length === 0 ? (
              <li className="base-select-option" style={{ opacity: 0.5, cursor: 'default' }}>
                Không có lựa chọn
              </li>
            ) : (
              normalizedOptions.map((opt, i) => {
                const isSelected = String(opt.value) === String(value ?? '');
                return (
                  <li key={`${opt.value}-${i}`} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => handleSelect(opt)}
                      className={`base-select-option ${isSelected ? 'is-selected' : ''}`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <span className="isax-b icon-tick-circle text-xs shrink-0"></span>}
                    </button>
                  </li>
                );
              })
            )}
          </ul>,
          document.body
        )}

      {error && (
        <span className="base-select-error" id={`${fieldId}-error`} role="alert">
          <span className="isax icon-info-circle" style={{ fontSize: 13 }}></span>
          {error}
        </span>
      )}
      {!error && helperText && (
        <span className="base-select-helper" id={`${fieldId}-helper`}>
          {helperText}
        </span>
      )}
    </div>
  );
}

export default Select;
