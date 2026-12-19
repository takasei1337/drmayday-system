import { Children, isValidElement, useId, useRef, useState } from "react";
import {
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
      <div className="v2-field-box">{children}</div>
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

function optionData(option) {
  return option != null && typeof option === "object"
    ? option
    : { value: option, label: String(option) };
}

function explicitValues(children) {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) return [];
    if (child.type === "option")
      return [child.props.value ?? String(child.props.children)];
    return explicitValues(child.props.children);
  });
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
  ...props
}) {
  const field = useField({ ...props, error, helperText });
  const items = options?.length ? options.map(optionData) : null;
  const values = items
    ? items.map((item) => item.value)
    : explicitValues(children);
  const needsPrompt =
    !props.multiple &&
    !values.includes("") &&
    (placeholder || value === "" || value === null || !values.length);

  function select(event) {
    // Preserve numeric IDs supplied as option values, including values from JSX children.
    const raw = values.find((option) => String(option) === event.target.value);
    if (!props.multiple && raw !== undefined && typeof raw !== "string") {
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
        className={cx("v2-control", className)}
        value={value === null ? "" : value}
        onChange={select}
      >
        {needsPrompt && (
          <option value="" disabled={props.required}>
            {placeholder || "Chọn một mục"}
          </option>
        )}
        {items
          ? items.map((item) => (
              <option
                key={item.value}
                value={item.value}
                disabled={item.disabled}
              >
                {item.label ?? String(item.value)}
              </option>
            ))
          : children}
      </select>
      {!props.multiple && <ChevronDown size={17} aria-hidden="true" />}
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
