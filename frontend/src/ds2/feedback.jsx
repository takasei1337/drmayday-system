import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  CircleAlert,
  Ellipsis,
  Info,
  TriangleAlert,
  X,
} from "lucide-react";
import { Button } from "./fields";
import { Icon } from "./surfaces";
import "./feedback.css";

export function Modal({
  open = false,
  onClose,
  title,
  children,
  footer,
  size = "md",
  closeOnBackdrop = true,
  showCloseButton = true,
  className = "",
  describedBy,
}) {
  const ref = useRef(null);
  const heading = useId();
  const backdrop = useRef(false);

  // The native top layer makes the background inert, including nested dialogs.
  useLayoutEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <dialog
      ref={ref}
      className={`v2-modal ${className}`}
      data-size={size}
      aria-modal="true"
      aria-labelledby={title ? heading : undefined}
      aria-label={title ? undefined : "Hộp thoại"}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
      }}
      onPointerDown={(event) => {
        backdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (
          closeOnBackdrop &&
          backdrop.current &&
          event.target === event.currentTarget
        )
          onClose?.();
      }}
    >
      <div className="v2-modal-frame">
        {(title || showCloseButton) && (
          <header>
            {title && <h2 id={heading}>{title}</h2>}
            {showCloseButton && (
              <button
                type="button"
                className="v2-icon-action"
                onClick={onClose}
                aria-label="Đóng hộp thoại"
              >
                <X size={20} aria-hidden />
              </button>
            )}
          </header>
        )}
        <div className="v2-modal-content">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </dialog>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = "Xác nhận thao tác",
  message,
  confirmLabel = "Xác nhận",
  cancelLabel = "Hủy",
  loading = false,
  variant = "default",
}) {
  const id = useId();
  const danger = variant === "destructive" || variant === "danger";
  const Symbol = danger ? TriangleAlert : Info;
  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      showCloseButton={!loading}
      title={title}
      size="sm"
      describedBy={id}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={loading}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={danger ? "destructive" : "primary"}
            onClick={onConfirm}
            loading={loading}
            disabled={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="v2-confirm" data-danger={danger}>
        <Symbol size={22} aria-hidden />
        <div id={id}>{message}</div>
      </div>
    </Modal>
  );
}

// Menus and hints share viewport collision handling. Portal into an open dialog
// when present so the popup remains in its interactive top layer.
function usePopup(visible, anchor, panel, placement) {
  useLayoutEffect(() => {
    if (!visible) return;
    const node = panel.current;
    const trigger = anchor.current;
    const place = () => {
      const box = trigger.getBoundingClientRect();
      const below = window.innerHeight - box.bottom - 16;
      const above = box.top - 16;
      const upwards =
        placement === "top"
          ? above >= node.scrollHeight || above > below
          : below < node.scrollHeight && above > below;
      const target =
        placement === "right"
          ? box.right - node.offsetWidth
          : placement === "left"
            ? box.left
            : (box.left + box.right - node.offsetWidth) / 2;
      Object.assign(node.style, {
        left:
          Math.max(
            8,
            Math.min(target, window.innerWidth - node.offsetWidth - 8),
          ) + "px",
        maxHeight: Math.max(0, upwards ? above : below) + "px",
        top: upwards ? "auto" : box.bottom + 8 + "px",
        bottom: upwards ? window.innerHeight - box.top + 8 + "px" : "auto",
        visibility:
          box.top >= window.innerHeight || box.bottom < 0
            ? "hidden"
            : "visible",
      });
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(trigger);
    observer.observe(node);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [visible, anchor, panel, placement]);
  return visible
    ? anchor.current?.closest("dialog, main") || document.body
    : null;
}

export function Dropdown({
  trigger,
  items = [],
  align = "right",
  width = "auto",
  className = "",
}) {
  const id = useId();
  const anchor = useRef(null);
  const panel = useRef(null);
  const [entry, setEntry] = useState(null);
  const open = entry !== null;
  const host = usePopup(open, anchor, panel, align);
  const buttons = () => [...panel.current.querySelectorAll("button:enabled")];

  function close() {
    setEntry(null);
    anchor.current
      ?.querySelector('[aria-haspopup="menu"]')
      ?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (!open) return;
    (buttons().at(entry) || panel.current).focus({ preventScroll: true });
    if (entry === -1) panel.current.scrollTop = panel.current.scrollHeight;
    const dismiss = (event) => {
      if (
        !anchor.current.contains(event.target) &&
        !panel.current.contains(event.target)
      )
        setEntry(null);
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
    };
  }, [open, entry]);

  function navigate(event) {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    const choices = buttons();
    if (!choices.length) return;
    const i = choices.indexOf(document.activeElement);
    const target = {
      ArrowDown: (i + 1) % choices.length,
      ArrowUp: (i - 1 + choices.length) % choices.length,
      Home: 0,
      End: choices.length - 1,
    }[event.key];
    if (typeof target === "number") {
      event.preventDefault();
      event.stopPropagation();
      choices[target].focus();
    }
  }

  const triggerProps = {
    "aria-expanded": open,
    "aria-haspopup": "menu",
    "aria-controls": open ? id : undefined,
  };
  return (
    <>
      <span
        ref={anchor}
        className={`v2-menu-anchor ${className}`}
        onClick={(event) => {
          event.stopPropagation();
          if (!event.defaultPrevented) setEntry(open ? null : 0);
        }}
        onKeyDown={(event) => {
          if (!open && ["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            event.stopPropagation();
            setEntry(event.key === "ArrowUp" ? -1 : 0);
          }
        }}
      >
        {isValidElement(trigger) ? (
          cloneElement(trigger, triggerProps)
        ) : (
          <button type="button" {...triggerProps}>
            {trigger}
          </button>
        )}
      </span>
      {host &&
        createPortal(
          <div
            role="menu"
            id={id}
            tabIndex={-1}
            ref={panel}
            className="v2-action-menu"
            aria-label={trigger?.props?.["aria-label"] || "Thao tác"}
            style={width === "auto" ? undefined : { width }}
            onKeyDown={navigate}
            onClick={(event) => event.stopPropagation()}
          >
            {items.map((item, i) =>
              item.divider ? (
                <hr key={i} role="separator" />
              ) : (
                <button
                  key={i}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  data-danger={
                    item.variant === "destructive" || item.variant === "danger"
                  }
                  disabled={item.disabled}
                  onClick={(event) => {
                    close();
                    item.onClick?.(event);
                  }}
                >
                  {item.icon && <Icon name={item.icon} size={16} />}
                  <span>{item.label}</span>
                </button>
              ),
            )}
          </div>,
          host,
        )}
    </>
  );
}

export function TableActionMenu({
  title = "Tùy chọn thao tác",
  icon,
  ...props
}) {
  return (
    <Dropdown
      {...props}
      trigger={
        <button
          type="button"
          className="v2-icon-action"
          aria-label={title}
          title={title}
        >
          {icon ? (
            <Icon name={icon} size={18} />
          ) : (
            <Ellipsis size={20} aria-hidden />
          )}
        </button>
      }
    />
  );
}

export function Tooltip({
  content,
  position = "top",
  children,
  className = "",
  overflowOnly = false,
}) {
  const id = useId();
  const anchor = useRef(null);
  const panel = useRef(null);
  const leaveTimer = useRef(null);
  useEffect(() => () => clearTimeout(leaveTimer.current), []);
  const [clipped, setClipped] = useState(false);
  const [visible, setVisible] = useState(false);
  const allowed =
    content != null && content !== "" && (!overflowOnly || clipped);
  const host = usePopup(visible && allowed, anchor, panel, position);

  useLayoutEffect(() => {
    if (!overflowOnly) return;
    const el = anchor.current;
    const measure = () => {
      const child = el.firstElementChild;
      setClipped(
        el.scrollWidth > el.clientWidth ||
          el.scrollHeight > el.clientHeight ||
          (child
            ? child.scrollWidth > child.clientWidth ||
              child.scrollHeight > child.clientHeight
            : false),
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [overflowOnly, content]);
  useEffect(() => {
    if (!visible) return;
    const dismiss = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setVisible(false);
      }
    };
    document.addEventListener("keydown", dismiss, true);
    return () => document.removeEventListener("keydown", dismiss, true);
  }, [visible]);

  const interactive =
    isValidElement(children) &&
    (["button", "a", "input"].includes(children.type) ||
      Boolean(children.props?.to || children.props?.href));
  const description = host ? id : undefined;
  const show = () => {
    clearTimeout(leaveTimer.current);
    if (allowed) setVisible(true);
  };
  const leave = () => {
    leaveTimer.current = setTimeout(() => setVisible(false), 160);
  };
  return (
    <span
      ref={anchor}
      className={`v2-tip-anchor ${className}`}
      onMouseEnter={show}
      onMouseLeave={leave}
      onFocus={show}
      onBlur={() => setVisible(false)}
      tabIndex={!interactive && allowed ? 0 : undefined}
      aria-describedby={interactive ? undefined : description}
    >
      {interactive
        ? cloneElement(children, {
            "aria-describedby":
              description || children.props["aria-describedby"],
          })
        : children}
      {host &&
        createPortal(
          <span
            className="v2-tip"
            onMouseEnter={show}
            id={id}
            role="tooltip"
            ref={panel}
          >
            {content}
          </span>,
          host,
        )}
    </span>
  );
}

export function TruncatedText({
  text,
  children,
  maxWidthClass = "max-w-[240px]",
  alwaysTooltip = false,
  position,
  className = "",
}) {
  const value =
    text ?? (["number", "string"].includes(typeof children) ? children : null);
  return (
    <Tooltip
      className={`v2-truncate ${maxWidthClass} ${className}`}
      overflowOnly={!alwaysTooltip}
      content={value}
      position={position}
    >
      {children ?? text}
    </Tooltip>
  );
}

export function Alert({
  title,
  message,
  children,
  variant = "info",
  actions = [],
  dismissible = false,
  onDismiss,
  className = "",
}) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  const Symbol =
    {
      success: CheckCircle2,
      warning: TriangleAlert,
      error: CircleAlert,
      danger: CircleAlert,
    }[variant] || Info;
  return (
    <div role="alert" className={`v2-alert ${className}`} data-kind={variant}>
      <Symbol size={20} aria-hidden />
      <div>
        {title && <strong>{title}</strong>}
        {message ?? children}
        {actions.length > 0 && (
          <div className="v2-alert-actions">
            {actions.map((action, i) => (
              <button
                key={i}
                type="button"
                disabled={action.disabled}
                onClick={action.onClick}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {dismissible && (
        <button
          type="button"
          className="v2-icon-action"
          aria-label="Đóng thông báo"
          onClick={() => {
            setDismissed(true);
            onDismiss?.();
          }}
        >
          <X size={18} aria-hidden />
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title = "Không có dữ liệu",
  description,
  action,
  className = "",
}) {
  return (
    <div className={`v2-empty ${className}`}>
      {icon && (
        <span>
          <Icon name={icon} size={24} />
        </span>
      )}
      <strong>{title}</strong>
      {description && <div>{description}</div>}
      {action && (
        <Button type="button" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

function repeat(count, make) {
  return Array.from({ length: count }, (_, i) => make(i));
}

export function Skeleton({
  variant = "rect",
  width,
  height,
  lines = 3,
  className = "",
}) {
  if (variant === "card" || variant === "text") {
    return (
      <div
        className={`v2-placeholder v2-placeholder-${variant} ${className}`}
        style={{ width }}
      >
        {variant === "card" && <Skeleton width="52%" height={20} />}
        {repeat(lines, (i) => (
          <Skeleton
            key={i}
            height={height ?? 12}
            width={i === lines - 1 && lines > 1 ? "68%" : "100%"}
          />
        ))}
      </div>
    );
  }
  const circle = variant === "circle";
  const size = width ?? height ?? 40;
  return (
    <span
      className={`v2-placeholder-line ${className}`}
      aria-hidden
      style={{
        width: circle ? size : width,
        height: circle ? size : (height ?? 16),
        borderRadius: circle ? "50%" : undefined,
      }}
    />
  );
}

function Waiting({ className = "", children, label }) {
  return (
    <div role="status" aria-label={label} className={`v2-waiting ${className}`}>
      {children}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 6, className = "" }) {
  return (
    <Waiting
      label="Đang tải danh sách"
      className={`v2-placeholder-card ${className}`}
    >
      {repeat(rows + 1, (r) => (
        <div key={r} className="v2-placeholder-row">
          {repeat(cols, (c) => (
            <Skeleton key={c} width={r ? "85%" : "55%"} height={r ? 14 : 12} />
          ))}
        </div>
      ))}
    </Waiting>
  );
}

export function CardSkeleton({ count = 3, className }) {
  return (
    <Waiting label="Đang tải nội dung" className={className}>
      {repeat(count, (i) => (
        <Skeleton key={i} variant="card" />
      ))}
    </Waiting>
  );
}

export function StatSkeleton({ count = 4, className = "" }) {
  return (
    <Waiting
      label="Đang tải thống kê"
      className={`v2-placeholder-stats ${className}`}
    >
      {repeat(count, (i) => (
        <div className="v2-placeholder v2-placeholder-card" key={i}>
          <Skeleton width="65%" height={12} />
          <Skeleton width="34%" height={28} />
        </div>
      ))}
    </Waiting>
  );
}

export function DetailSkeleton({ className }) {
  return (
    <Waiting label="Đang tải chi tiết" className={className}>
      <Skeleton width="42%" height={28} />
      <Skeleton variant="card" lines={4} />
      <Skeleton variant="card" />
    </Waiting>
  );
}
