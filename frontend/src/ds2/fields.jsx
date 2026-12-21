import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CircleMinus,
  Eye,
  EyeOff,
  LoaderCircle,
  Search,
  X,
} from "lucide-react";
import { Icon } from "./surfaces";
import { evaluatePasswordRules } from "../utils/validationUtils";
import { normalizeSearchText } from "../utils/searchUtils";
import "./fields.css";

const cx = (...names) => names.filter(Boolean).join(" ");

function Glyph({ icon }) {
  if (isValidElement(icon)) return <span aria-hidden="true">{icon}</span>;
  return icon ? <Icon name={icon} size={18} /> : null;
}

export function Button({
  variant = "primary",
  size = "md",
  loading,
  disabled,
  iconOnly,
  leadingIcon,
  trailingIcon,
  fullWidth,
  minWidth,
  tableAction,
  style,
  className,
  type = "button",
  children,
  ...props
}) {
  const compact = tableAction && size === "md";
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-variant={variant}
      data-size={compact ? "sm" : size}
      className={cx(
        "v2-btn",
        iconOnly && "v2-btn-icon",
        fullWidth && "v2-btn-wide",
        className,
      )}
      style={{ minWidth, ...style }}
    >
      {loading ? (
        <LoaderCircle className="v2-spinner" size={18} aria-hidden="true" />
      ) : (
        <Glyph icon={leadingIcon} />
      )}
      {iconOnly && leadingIcon ? (
        <span className="v2-visually-hidden">{children}</span>
      ) : (
        children
      )}
      {!loading && <Glyph icon={trailingIcon} />}
    </button>
  );
}

function useField({
  id,
  error,
  helperText,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
}) {
  const generated = useId();
  const fieldId = id || generated;
  const hint = error || helperText;
  const hintId = fieldId + (error ? "-error" : "-helper");
  return {
    id: fieldId,
    "aria-invalid": error ? true : invalid,
    "aria-describedby": cx(describedBy, hint && hintId) || undefined,
  };
}

function Hint({ id, error, helperText }) {
  if (error)
    return (
      <span id={id + "-error"} className="v2-field-error" role="alert">
        <CircleAlert size={15} aria-hidden="true" />
        {error === true ? "Kiểm tra lại thông tin." : error}
      </span>
    );
  return helperText ? (
    <span id={id + "-helper"} className="v2-field-help">
      {helperText}
    </span>
  ) : null;
}

function Field({
  id,
  label,
  required,
  error,
  helperText,
  wrapperClassName,
  counter,
  boxRef,
  children,
}) {
  return (
    <div className={cx("v2-field", wrapperClassName)}>
      {(label || counter) && (
        <div className="v2-field-head">
          {label && (
            <label htmlFor={id}>
              {label}
              {required && <span aria-hidden="true"> *</span>}
            </label>
          )}
          {counter}
        </div>
      )}
      <div ref={boxRef} className="v2-field-box">{children}</div>
      <Hint id={id} error={error} helperText={helperText} />
    </div>
  );
}

export function Input({
  type = "text",
  label,
  helperText,
  error,
  className,
  wrapperClassName,
  leadingIcon,
  trailingIcon,
  onTrailingIconClick,
  trailingIconLabel,
  value,
  onChange,
  ref,
  ...props
}) {
  const field = useField({ ...props, error, helperText });
  const [visible, setVisible] = useState(false);
  const [hasText, setHasText] = useState(Boolean(props.defaultValue));
  const input = useRef(null);
  const password = type === "password";
  const search = type === "search";
  const clear =
    search &&
    !props.readOnly &&
    !props.disabled &&
    (value == null ? hasText : Boolean(value));

  function clearSearch() {
    const node = input.current;
    if (value == null) node.value = "";
    setHasText(false);
    onChange?.({ target: { name: node.name, value: "" } });
    node.focus();
  }

  const action = password
    ? () => setVisible(!visible)
    : clear
      ? clearSearch
      : onTrailingIconClick;
  const actionLabel = password
    ? visible
      ? "Ẩn mật khẩu"
      : "Hiện mật khẩu"
    : clear
      ? "Xóa tìm kiếm"
      : trailingIconLabel || label || "Tùy chọn";
  const end = password ? (visible ? EyeOff : Eye) : clear ? X : trailingIcon;

  return (
    <Field
      {...field}
      label={label}
      required={props.required}
      error={error}
      helperText={helperText}
      wrapperClassName={wrapperClassName}
    >
      <Glyph icon={leadingIcon || (search && Search)} />
      <input
        {...props}
        {...field}
        ref={(node) => {
          input.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        type={password && visible ? "text" : type}
        className={cx("v2-control", className)}
        value={value}
        onChange={(event) => {
          if (search && value == null) setHasText(Boolean(event.target.value));
          onChange?.(event);
        }}
      />
      {end &&
        (action ? (
          <button
            type="button"
            className="v2-field-action"
            aria-label={actionLabel}
            disabled={props.disabled}
            onClick={action}
          >
            <Glyph icon={end} />
          </button>
        ) : (
          <Glyph icon={end} />
        ))}
    </Field>
  );
}

export function DatePicker(props) {
  return <Input {...props} type="date" />;
}

export function Textarea({
  label,
  helperText,
  error,
  className,
  wrapperClassName,
  rows = 4,
  value,
  onChange,
  showCharCount,
  maxLength,
  ...props
}) {
  const field = useField({ ...props, error, helperText });
  const [length, setLength] = useState(props.defaultValue?.length || 0);
  const counter =
    showCharCount && maxLength ? (
      <span className="v2-field-help">
        {value?.length ?? length}/{maxLength}
      </span>
    ) : null;
  return (
    <Field
      {...field}
      label={label}
      required={props.required}
      error={error}
      helperText={helperText}
      wrapperClassName={wrapperClassName}
      counter={counter}
    >
      <textarea
        {...props}
        {...field}
        className={cx("v2-control", className)}
        rows={rows}
        maxLength={maxLength}
        value={value}
        onChange={(event) => {
          if (value == null && showCharCount)
            setLength(event.target.value.length);
          onChange?.(event);
        }}
      />
    </Field>
  );
}

function optionText(node) {
  return Children.toArray(node)
    .map((part) => {
      if (typeof part === "string" || typeof part === "number")
        return String(part);
      if (isValidElement(part)) return optionText(part.props.children);
      return "";
    })
    .join("");
}

function parseOptionChildren(children) {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) return [];
    if (child.type === "option") {
      const text = optionText(child.props.children);
      const val =
        child.props.value !== undefined ? child.props.value : text;
      return [
        {
          value: val,
          label: child.props.children,
          text,
          disabled: Boolean(child.props.disabled),
        },
      ];
    }
    return parseOptionChildren(child.props.children);
  });
}

function optionData(option) {
  if (option != null && typeof option === "object") {
    const label = option.label ?? String(option.value);
    const text =
      typeof label === "string" || typeof label === "number"
        ? String(label)
        : String(option.value);
    return { ...option, label, text, disabled: Boolean(option.disabled) };
  }
  const text = String(option);
  return { value: option, label: text, text, disabled: false };
}

function explicitValues(children) {
  return parseOptionChildren(children).map((item) => item.value);
}

export function Select({
  label,
  helperText,
  error,
  placeholder,
  options,
  children,
  className,
  wrapperClassName,
  onChange,
  value,
  defaultValue,
  multiple,
  searchable,
  ...props
}) {
  const field = useField({ ...props, error, helperText });
  const items = options?.length ? options.map(optionData) : null;
  const rawOptions = items || parseOptionChildren(children);
  const values = rawOptions.map((item) => item.value);
  const hasEmptyOption = rawOptions.some((o) => String(o.value) === "");

  const [innerValue, setInnerValue] = useState(() =>
    defaultValue !== undefined
      ? defaultValue
      : !hasEmptyOption && placeholder
        ? ""
        : (rawOptions[0]?.value ?? ""),
  );
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [filterText, setFilterText] = useState("");
  const boxRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const searchInputRef = useRef(null);
  const listboxId = field.id + "-listbox";

  const currentValue =
    value !== undefined ? (value === null ? "" : value) : innerValue;
  const needsPrompt =
    !multiple &&
    !hasEmptyOption &&
    (Boolean(placeholder) || currentValue === "" || !rawOptions.length);

  const menuOptions = needsPrompt
    ? [
        {
          value: "",
          label: placeholder || "Chọn một mục",
          text: placeholder || "Chọn một mục",
          disabled: Boolean(props.required),
          isPlaceholder: true,
        },
        ...rawOptions,
      ]
    : rawOptions;

  const showSearch =
    searchable !== undefined ? Boolean(searchable) : menuOptions.length >= 4;
  const normFilter = showSearch ? normalizeSearchText(filterText) : "";
  const visibleOptions = normFilter
    ? menuOptions.filter((opt) =>
        normalizeSearchText(opt.text).includes(normFilter),
      )
    : menuOptions;

  const selectedIndex = menuOptions.findIndex(
    (o) => String(o.value) === String(currentValue),
  );
  const selectedOption =
    (selectedIndex >= 0 ? menuOptions[selectedIndex] : menuOptions[0]) || null;

  const commitOption = (opt) => {
    if (!opt || opt.disabled) return;
    if (value === undefined) setInnerValue(opt.value);
    setOpen(false);
    setFilterText("");
    triggerRef.current?.focus({ preventScroll: true });
    onChange?.({ target: { value: opt.value, name: props.name } });
  };

  useEffect(() => {
    if (open && props.disabled) {
      setOpen(false);
      setFilterText("");
    }
    if (!open && filterText) {
      setFilterText("");
    }
  }, [open, props.disabled, filterText]);

  useLayoutEffect(() => {
    if (multiple || !open || props.disabled) return;
    const node = panelRef.current;
    const anchorEl = boxRef.current || triggerRef.current;
    if (!node || !anchorEl) return;

    const place = () => {
      const box = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const below = vh - box.bottom - 12;
      const above = box.top - 12;

      node.style.minWidth = Math.max(box.width, 86) + "px";
      node.style.maxWidth = Math.min(Math.max(box.width, 320), vw - 16) + "px";

      const measuredHeight = node.scrollHeight;
      const upwards = below < Math.min(measuredHeight, 220) && above > below;
      const maxH = Math.max(96, Math.min(300, upwards ? above : below));
      const width = node.offsetWidth || box.width;
      const left = Math.max(8, Math.min(box.left, vw - width - 8));

      node.style.left = left + "px";
      node.style.maxHeight = maxH + "px";
      node.style.top = upwards ? "auto" : box.bottom + 6 + "px";
      node.style.bottom = upwards ? vh - box.top + 6 + "px" : "auto";
      node.style.visibility = box.top >= vh || box.bottom < 0 ? "hidden" : "visible";
    };

    place();
    const selectedVisibleIdx = visibleOptions.findIndex(
      (o) => String(o.value) === String(currentValue) && !o.disabled,
    );
    const initialIdx =
      selectedVisibleIdx >= 0
        ? selectedVisibleIdx
        : visibleOptions.findIndex((o) => !o.disabled);
    setActiveIndex(initialIdx);
    if (showSearch) {
      requestAnimationFrame(() => searchInputRef.current?.focus({ preventScroll: true }));
    }

    const dismiss = (event) => {
      if (
        !boxRef.current?.contains(event.target) &&
        !panelRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    observer?.observe(anchorEl);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
    };
  }, [multiple, open, props.disabled, menuOptions.length, selectedIndex]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = panelRef.current?.querySelector(`[data-option-index="${activeIndex}"]`);
    el?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex]);

  if (multiple) {
    function selectNative(event) {
      const raw = values.find((option) => String(option) === event.target.value);
      if (raw !== undefined && typeof raw !== "string") {
        onChange?.({ target: { value: raw, name: event.target.name } });
      } else onChange?.(event);
    }
    return (
      <Field
        {...field}
        label={label}
        required={props.required}
        error={error}
        helperText={helperText}
        wrapperClassName={wrapperClassName}
      >
        <select
          {...props}
          {...field}
          multiple
          className={cx("v2-control", className)}
          value={value === null ? "" : value}
          defaultValue={defaultValue}
          onChange={selectNative}
        >
          {items
            ? items.map((item) => (
                <option
                  key={item.value}
                  value={item.value}
                  disabled={item.disabled}
                >
                  {item.label}
                </option>
              ))
            : children}
        </select>
      </Field>
    );
  }

  const moveActive = (delta) => {
    const len = visibleOptions.length;
    if (!len) return;
    let next = activeIndex < 0 ? (delta > 0 ? 0 : len - 1) : activeIndex;
    for (let i = 0; i < len; i++) {
      next = (next + delta + len) % len;
      if (!visibleOptions[next].disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const handleKeyDown = (event) => {
    if (props.disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    } else if (event.key === "Tab") {
      setOpen(false);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === "Home" && document.activeElement !== searchInputRef.current) {
      event.preventDefault();
      const first = visibleOptions.findIndex((o) => !o.disabled);
      if (first >= 0) setActiveIndex(first);
    } else if (event.key === "End" && document.activeElement !== searchInputRef.current) {
      event.preventDefault();
      for (let i = visibleOptions.length - 1; i >= 0; i--) {
        if (!visibleOptions[i].disabled) {
          setActiveIndex(i);
          break;
        }
      }
    } else if (
      event.key === "Enter" ||
      (event.key === " " && document.activeElement !== searchInputRef.current)
    ) {
      event.preventDefault();
      if (activeIndex >= 0 && visibleOptions[activeIndex]) {
        commitOption(visibleOptions[activeIndex]);
      }
    }
  };

  const portalHost =
    open && !props.disabled && typeof document !== "undefined"
      ? boxRef.current?.closest("dialog") || document.body
      : null;

  return (
    <Field
      {...field}
      label={label}
      required={props.required}
      error={error}
      helperText={helperText}
      wrapperClassName={wrapperClassName}
      boxRef={boxRef}
    >
      <button
        type="button"
        ref={triggerRef}
        id={field.id}
        aria-label={props["aria-label"]}
        aria-labelledby={props["aria-labelledby"]}
        aria-invalid={field["aria-invalid"]}
        aria-describedby={field["aria-describedby"]}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={props.disabled}
        autoFocus={props.autoFocus}
        className={cx(
          "v2-control v2-select-trigger",
          selectedOption?.isPlaceholder && "is-placeholder",
          className,
        )}
        onClick={() => {
          if (props.disabled) return;
          setOpen((prev) => !prev);
        }}
        onKeyDown={handleKeyDown}
      >
        <span className="v2-select-value">
          {selectedOption ? selectedOption.label : placeholder || "Chọn một mục"}
        </span>
      </button>
      <ChevronDown size={17} aria-hidden="true" />
      {(props.name || props.required) && (
        <input
          className="v2-visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          name={props.name}
          required={props.required}
          disabled={props.disabled}
          value={currentValue == null ? "" : String(currentValue)}
          onChange={() => {}}
          onInvalid={() => triggerRef.current?.focus()}
        />
      )}
      {portalHost &&
        createPortal(
          <div
            ref={panelRef}
            id={listboxId}
            role="listbox"
            aria-label={props["aria-label"] || (typeof label === "string" ? label : "Tùy chọn")}
            className="v2-select-menu"
            onKeyDown={handleKeyDown}
            onClick={(event) => event.stopPropagation()}
          >
            {showSearch && (
              <div className="v2-select-search">
                <Search size={15} aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={filterText}
                  onChange={(e) => {
                    setFilterText(e.target.value);
                    setActiveIndex(0);
                  }}
                  placeholder="Tìm nhanh..."
                  aria-label="Lọc danh sách lựa chọn"
                />
              </div>
            )}
            {visibleOptions.length === 0 ? (
              <div className="v2-select-empty">Không có lựa chọn phù hợp</div>
            ) : (
              visibleOptions.map((opt, idx) => {
                const isSelected =
                  selectedOption != null &&
                  String(opt.value) === String(selectedOption.value) &&
                  opt.text === selectedOption.text;
                return (
                  <button
                    key={`${String(opt.value)}-${idx}`}
                    type="button"
                    role="option"
                    data-option-index={idx}
                    aria-selected={isSelected}
                    data-active={idx === activeIndex || undefined}
                    disabled={opt.disabled}
                    className="v2-select-option"
                    onMouseEnter={() => {
                      if (!opt.disabled) setActiveIndex(idx);
                    }}
                    onClick={() => commitOption(opt)}
                  >
                    <span>{opt.label}</span>
                    {isSelected && <Check size={16} aria-hidden="true" />}
                  </button>
                );
              })
            )}
          </div>,
          portalHost,
        )}
    </Field>
  );
}

function Choice({
  label,
  error,
  helperText,
  type,
  className,
  indeterminate,
  labelPosition,
  size,
  ...props
}) {
  const field = useField({ ...props, error, helperText });
  return (
    <div className={cx("v2-choice", className)}>
      <label htmlFor={field.id} data-size={size} data-position={labelPosition}>
        <input
          {...props}
          {...field}
          type={type}
          ref={(node) => {
            if (node && type === "checkbox")
              node.indeterminate = !!indeterminate;
          }}
        />
        {label && <span>{label}</span>}
      </label>
      <Hint id={field.id} error={error} helperText={helperText} />
    </div>
  );
}

export function Checkbox(props) {
  return <Choice {...props} type="checkbox" />;
}

export function Radio(props) {
  return <Choice {...props} type="radio" />;
}

export function Switch({ onChange, ...props }) {
  return (
    <Choice
      {...props}
      type="checkbox"
      role="switch"
      onChange={(event) => onChange?.(event.target.checked)}
    />
  );
}

export function RadioGroup({
  label,
  options = [],
  value,
  onChange,
  name,
  direction = "vertical",
  helperText,
  error,
  className,
  required,
  ...props
}) {
  const field = useField({ ...props, error, helperText });
  return (
    <fieldset {...props} {...field} className={cx("v2-radio-group", className)}>
      {label && (
        <legend>
          {label}
          {required && <span aria-hidden="true"> *</span>}
        </legend>
      )}
      <div data-direction={direction}>
        {options.map(optionData).map((item) => (
          <Radio
            key={item.value}
            name={name || field.id}
            value={item.value}
            required={required}
            checked={String(value) === String(item.value)}
            disabled={item.disabled}
            label={item.label ?? String(item.value)}
            onChange={(event) => onChange?.(event.target.value)}
          />
        ))}
      </div>
      <Hint id={field.id} error={error} helperText={helperText} />
    </fieldset>
  );
}

export function PasswordRequirements({ password = "", className, ...props }) {
  const { rules, strength, strengthLabel } = evaluatePasswordRules(password);
  const level = ["empty", "weak", "fair", "good", "strong"].indexOf(strength);
  return (
    <div
      {...props}
      className={cx("v2-password", className)}
      data-strength={strength}
    >
      <div className="v2-field-head">
        <strong>Yêu cầu mật khẩu</strong>
        <span role="status">{strengthLabel}</span>
      </div>
      <div className="v2-meter" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} data-active={n <= level} />
        ))}
      </div>
      <ul>
        {rules.map((rule) => (
          <li
            key={rule.key}
            data-passed={rule.passed}
            data-required={rule.required}
          >
            <Glyph icon={rule.passed ? CircleCheck : CircleMinus} />
            <span>
              <span className="v2-visually-hidden">
                {rule.passed ? "Đạt. " : "Chưa đạt. "}
              </span>
              {rule.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
