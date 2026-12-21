import { useLayoutEffect, useEffect, useId, useRef, useState } from "react";
import { TruncatedText } from "./feedback";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { buildPageItems } from "../utils/paginationUtils";
import {
  clearSearchHistory,
  filterAndRankEndToEnd,
  getSearchHistory,
  removeSearchHistoryItem,
  saveSearchHistory,
} from "../utils/searchUtils";
import { Button, Select } from "./fields";
import { Modal } from "./feedback";
import { Icon } from "./surfaces";
import "./data.css";

export function Table({
  containerClassName = "",
  containerStyle,
  minWidth,
  striped = false,
  hoverable = true,
  stickyActions = false,
  style,
  ...props
}) {
  return (
    <div
      className={`v2-table-wrap ${containerClassName}`}
      style={containerStyle}
      tabIndex={0}
      role="region"
      aria-label={props["aria-label"] || "Bảng dữ liệu"}
      data-sticky-actions={stickyActions || undefined}
    >
      <table
        {...props}
        data-striped={striped || undefined}
        data-hover={hoverable}
        style={{ minWidth, ...style }}
      />
    </div>
  );
}

export const TableHead = (props) => <thead {...props} />;
export const TableBody = (props) => <tbody {...props} />;

export function TableRow({ selected = false, onClick, onKeyDown, ...props }) {
  function activate(event) {
    onKeyDown?.(event);
    if (
      event.target !== event.currentTarget ||
      event.defaultPrevented ||
      !onClick
    )
      return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onClick(event);
    }
  }

  return (
    <tr
      tabIndex={onClick ? 0 : undefined}
      {...props}
      data-picked={selected || undefined}
      data-clickable={Boolean(onClick) || undefined}
      onClick={onClick}
      onKeyDown={activate}
    />
  );
}

export function TableCell({
  header,
  sticky,
  sortable,
  sortDir,
  onSort,
  align,
  width,
  style,
  children,
  ...props
}) {
  const Cell = header ? "th" : "td";
  const sort = { asc: "ascending", desc: "descending" }[sortDir];
  const SortIcon =
    sort === "ascending"
      ? ArrowUp
      : sort === "descending"
        ? ArrowDown
        : ArrowUpDown;
  const canSort = header && sortable;
  return (
    <Cell
      scope={header ? "col" : undefined}
      aria-sort={canSort ? sort || "none" : undefined}
      {...props}
      data-sticky={sticky || undefined}
      style={{ width, textAlign: align, ...style }}
    >
      {canSort ? (
        <button type="button" className="v2-sort" onClick={onSort}>
          {children}
          <SortIcon aria-hidden="true" size={15} />
        </button>
      ) : !header && (typeof children === "string" || typeof children === "number") ? (
        <TruncatedText text={String(children)} maxWidthClass="max-w-[240px]" />
      ) : (
        children
      )}
    </Cell>
  );
}

export function TableEmpty({
  colSpan = 1,
  message = "Chưa có dữ liệu.",
  icon = "document",
}) {
  return (
    <tr>
      <td colSpan={colSpan}>
        <div className="v2-table-empty">
          {icon && <Icon name={icon} size={24} aria-hidden="true" />}
          {message}
        </div>
      </td>
    </tr>
  );
}

export function Tabs({
  tabs = [],
  activeTab,
  onChange,
  className = "",
  fullWidth,
  size = "md",
  variant = "underline",
  showBadge,
  idPrefix = "",
  ariaLabel = "Chọn mục",
}) {
  const selected = tabs.find((item) => item.id === activeTab && !item.disabled);
  const focusable = selected ?? tabs.find((item) => !item.disabled);

  // Arrow keys move focus without fetching another set of records. Enter or Space commits.
  function move(event) {
    const buttons = Array.from(
      event.currentTarget.querySelectorAll("button:enabled"),
    );
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    const last = buttons.length - 1;
    const next = {
      ArrowLeft: index > 0 ? index - 1 : last,
      ArrowRight: index < last ? index + 1 : 0,
      Home: 0,
      End: last,
    }[event.key];
    if (next == null) return;
    event.preventDefault();
    buttons[next].focus();
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={move}
      className={`v2-tabs ${className}`}
      data-mode={variant}
      data-size={size}
      data-fill={fullWidth || undefined}
    >
      {tabs.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          id={`${idPrefix}tab-${item.id}`}
          aria-controls={item.panelId}
          aria-selected={selected === item}
          disabled={item.disabled}
          tabIndex={item === focusable ? 0 : -1}
          onClick={() => onChange?.(item.id)}
        >
          {item.icon && (
            <Icon
              name={item.icon}
              size={size === "lg" ? 20 : 16}
              aria-hidden="true"
            />
          )}
          {item.label}
          {showBadge && item.badge != null && (
            <span className="v2-tab-count">{item.badge}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export const TabBar = Tabs;

export function TabPanel({
  id,
  activeTab,
  idPrefix = "",
  className = "",
  children,
}) {
  if (id !== activeTab) return null;
  return (
    <section
      role="tabpanel"
      tabIndex={0}
      id={`${idPrefix}panel-${id}`}
      aria-labelledby={`${idPrefix}tab-${id}`}
      className={`v2-tab-panel ${className}`}
    >
      {children}
    </section>
  );
}

export function Pagination({
  currentPage = 1,
  totalItems,
  totalPages,
  pageSize = 10,
  pageSizeOptions = [5, 10, 20],
  maxVisible = 5,
  onPageChange,
  onPageSizeChange,
  className = "",
}) {
  const counted = totalItems != null;
  const pages = Math.max(
    1,
    counted ? Math.ceil(totalItems / pageSize) : Number(totalPages || 1),
  );
  const current = Number(currentPage);
  const sizes = [...new Set([...pageSizeOptions, pageSize].map(Number))].sort(
    (a, b) => a - b,
  );

  useEffect(() => {
    if (counted && current > pages) onPageChange?.(pages);
  }, [counted, current, pages, onPageChange]);

  if (counted ? !Number(totalItems) || current > pages : pages <= 1)
    return null;
  const first = (current - 1) * pageSize + 1;
  const end = Math.min(current * pageSize, totalItems);
  return (
    <footer className={`v2-pagebar ${className}`}>
      {counted && (
        <div className="v2-page-info">
          <span aria-live="polite">
            <b>
              {first}–{end}
            </b>{" "}
            / {totalItems}
          </span>
          {onPageSizeChange && (
            <div className="v2-page-size">
              Số dòng
              <Select
                aria-label="Số dòng mỗi trang"
                searchable={false}
                value={pageSize}
                onChange={(event) =>
                  onPageSizeChange(Number(event.target.value))
                }
              >
                {sizes.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Phân trang">
          <button
            type="button"
            aria-label="Trang trước"
            disabled={current <= 1}
            onClick={() => onPageChange?.(current - 1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className="v2-page-short" aria-live="polite">
            Trang {current} / {pages}
          </span>
          <div className="v2-page-list">
            {buildPageItems(current, pages, maxVisible).map((page) =>
              typeof page === "number" ? (
                <button
                  type="button"
                  key={page}
                  aria-label={`Trang ${page}`}
                  aria-current={page === current ? "page" : undefined}
                  onClick={() => page !== current && onPageChange?.(page)}
                >
                  {page}
                </button>
              ) : (
                <span aria-hidden="true" key={page}>
                  …
                </span>
              ),
            )}
          </div>
          <button
            type="button"
            aria-label="Trang sau"
            disabled={current >= pages}
            onClick={() => onPageChange?.(current + 1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </nav>
      )}
    </footer>
  );
}

export function Breadcrumb({
  items = [],
  separator = "chevron-right",
  className = "",
}) {
  if (items.length === 0) return null;
  return (
    <nav className={`v2-crumb ${className}`} aria-label="Đường dẫn">
      <ol>
        {items.map(({ label, href, icon }, index) => {
          const current = index === items.length - 1;
          const content = (
            <>
              {icon && <Icon name={icon} size={16} aria-hidden="true" />}
              {label}
            </>
          );
          return (
            <li key={index}>
              {index > 0 &&
                (separator === "slash" ? (
                  <span aria-hidden="true">/</span>
                ) : (
                  <ChevronRight size={14} aria-hidden="true" />
                ))}
              {!current && href ? (
                <Link to={href}>{content}</Link>
              ) : (
                <span aria-current={current ? "page" : undefined}>
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function ExpandableSearchForm({
  value = "",
  onChange,
  onSubmit,
  placeholder = "Tìm kiếm",
  historyScope = "global",
  ariaLabel = "Tìm kiếm dữ liệu",
  compactWidth = "",
  className = "",
  helperHint = "Có thể tìm bằng tên không dấu hoặc 4 số cuối số điện thoại.",
  showReconciliationHint = false,
}) {
  const id = useId();
  const input = useRef(null);
  const [history, setHistory] = useState([]);
  const popup = useRef(null);
  const edited = useRef(false);
  const [composing, setComposing] = useState(false);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const hint = showReconciliationHint && helperHint;
  const compactPlaceholder =
    !focused && !value.trim() && placeholder.length > 20
      ? placeholder.slice(0, 18).replace(/[\s,]+$/, "") + "..."
      : placeholder;

  useLayoutEffect(() => {
    const panel = popup.current;
    if (!panel) return;
    panel.showPopover?.();
    const position = () => {
      const box = input.current.closest("form").getBoundingClientRect();
      const w = Math.min(Math.max(280, box.width), window.innerWidth - 24);
      const below = window.innerHeight - box.bottom - 12;
      const above = box.top - 12;
      const up = below < 230 && above > below;
      Object.assign(panel.style, {
        width: w + "px",
        left:
          Math.max(12, Math.min(box.left, window.innerWidth - w - 12)) + "px",
        top: up ? "auto" : box.bottom + 5 + "px",
        bottom: up ? window.innerHeight - box.top + 5 + "px" : "auto",
        maxHeight: Math.max(90, Math.min(320, up ? above : below)) + "px",
      });
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open, history]);

  useEffect(() => {
    setOpen(false);
    edited.current = false;
  }, [historyScope]);

  // Live filters do not require a form submit. Only persist a settled edit,
  // never a URL restored on mount or an intermediate IME composition.
  useEffect(() => {
    if (!edited.current || composing || !value.trim()) return;
    const timer = setTimeout(() => {
      if (!edited.current) return;
      saveSearchHistory(historyScope, value);
      edited.current = false;
    }, 900);
    return () => clearTimeout(timer);
  }, [value, historyScope, composing]);

  function showRecent(term = "") {
    const recent = getSearchHistory(historyScope);
    const suggestions = filterAndRankEndToEnd(recent, term, text => [text]);
    setHistory(suggestions);
    // Leave live results accessible when the new query has no prior match.
    setOpen(!term.trim() || suggestions.length > 0);
  }

  function commit(query, restore = false) {
    const term = query.trim();
    if (term) saveSearchHistory(historyScope, term);
    if (restore) {
      onChange?.(term);
      input.current?.focus();
    }
    edited.current = false;
    setOpen(false);
    onSubmit?.(term);
  }

  function navigateHistory(event) {
    if (event.nativeEvent.isComposing) return;
    if (!open && event.key === "ArrowDown") {
      event.preventDefault();
      showRecent();
      return;
    }
    if (!open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      input.current?.focus();
      setOpen(false);
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const items = [...event.currentTarget.querySelectorAll("[data-recent]")];
      const index = items.indexOf(event.target);
      const next = event.key === "ArrowUp" ? index - 1 : index + 1;
      (
        items[
          index === -1 && event.key === "ArrowUp" ? items.length - 1 : next
        ] || input.current
      ).focus();
    }
  }

  return (
    <div
      className={`v2-search ${compactWidth} ${className}`}
      data-has-value={value.trim() ? "true" : undefined}
      onKeyDown={navigateHistory}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          if (edited.current && value.trim())
            saveSearchHistory(historyScope, value.trim());
          edited.current = false;
          setFocused(false);
          setOpen(false);
        }
      }}
    >
      <form
        role="search"
        aria-label={ariaLabel}
        onSubmit={(event) => {
          event.preventDefault();
          commit(value);
        }}
      >
        <button type="submit" aria-label="Tìm kiếm" title="Tìm kiếm">
          <Search size={18} aria-hidden="true" />
        </button>
        <input
          ref={input}
          type="search"
          aria-label={ariaLabel}
          placeholder={compactPlaceholder}
          aria-describedby={hint ? id : undefined}
          autoComplete="off"
          value={value}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          aria-controls={open ? id + "-history" : undefined}
          onFocus={() => {
            setFocused(true);
            showRecent();
          }}
          onClick={() => showRecent()}
          onChange={(event) => {
            showRecent(event.target.value);
            edited.current = true;
            onChange?.(event.target.value);
          }}
        />
        {value && (
          <button
            type="button"
            aria-label="Xóa từ khóa tìm kiếm"
            onClick={() => {
              input.current?.focus();
              showRecent();
              edited.current = false;
              onChange?.("");
            }}
          >
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </form>
      {hint && <p id={id}>{hint}</p>}
      {open && (
        <section
          ref={popup}
          id={id + "-history"}
          popover="manual"
          className="v2-recent"
          aria-label="Lịch sử tìm kiếm"
          onMouseDown={(event) => event.preventDefault()}
        >
          <div>
            <Clock3 size={16} aria-hidden="true" /> Gần đây
            <button
              type="button"
              disabled={!history.length}
              aria-label="Xóa tất cả lịch sử tìm kiếm"
              onClick={() => {
                edited.current = false;
                input.current.focus();
                setHistory(clearSearchHistory(historyScope));
              }}
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
          {!history.length && <p>Chưa có tìm kiếm gần đây.</p>}
          {history.map((term) => (
            <div key={term}>
              <button
                data-recent
                type="button"
                onClick={() => commit(term, true)}
              >
                {term}
              </button>
              <button
                type="button"
                aria-label={`Xóa "${term}" khỏi lịch sử`}
                onClick={() => {
                  edited.current = false;
                  input.current.focus();
                  removeSearchHistoryItem(historyScope, term);
                  setHistory(history.filter(item => item !== term));
                }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

export function FilterPanel({
  open = false,
  onOpen,
  onCancel,
  onApply,
  onReset,
  activeCount = 0,
  children,
  title = "Bộ lọc",
  applyLabel = "Áp dụng",
  disabled = false,
  className = "",
}) {
  const footer = (
    <div className="v2-filter-actions">
      {onReset && (
        <Button type="button" variant="ghost" onClick={onReset}>
          Đặt lại
        </Button>
      )}
      <Button type="button" variant="secondary" onClick={onCancel}>
        Hủy
      </Button>
      <Button type="button" onClick={onApply}>
        {applyLabel}
      </Button>
    </div>
  );
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={className}
        onClick={onOpen}
        disabled={disabled}
      >
        <SlidersHorizontal size={17} aria-hidden="true" /> {title}
        {activeCount > 0 && <span className="v2-tab-count">{activeCount}</span>}
      </Button>
      <Modal
        title={title}
        open={open}
        onClose={onCancel}
        footer={footer}
        size="sm"
      >
        <div className="v2-filter-fields">{children}</div>
      </Modal>
    </>
  );
}

export function TableHeader({ title, count, children }) {
  return (
    <header className="v2-list-header">
      <div className="v2-list-heading">
        <h2>{title}</h2>
        {count != null && <span className="v2-list-count">{count}</span>}
      </div>
      <div className="v2-list-controls">{children}</div>
    </header>
  );
}

export function TableSelectFilter({ label, value, options, onChange }) {
  const [draft, setDraft] = useState(null);
  const close = () => setDraft(null);
  return (
    <FilterPanel
      open={draft !== null}
      activeCount={value === "all" ? 0 : 1}
      onOpen={() => setDraft(value)}
      onCancel={close}
      onReset={() => setDraft("all")}
      onApply={() => {
        if (draft !== value) onChange(draft);
        close();
      }}
    >
      <Select
        label={label}
        value={draft ?? value}
        onChange={event => setDraft(event.target.value)}
        options={options}
      />
    </FilterPanel>
  );
}
