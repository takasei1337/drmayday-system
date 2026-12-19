import { isValidElement, useState } from "react";
import { Link } from "react-router-dom";
import {
  Route,
  LockKeyholeOpen,
  LayoutGrid,
  UserMinus,
  UserCheck,
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  CalendarCheck,
  Camera,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CircleMinus,
  CircleX,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Ellipsis,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  FolderPlus,
  HeartPulse,
  Hospital,
  House,
  ImageOff,
  Info,
  LockKeyhole,
  Minus,
  NotebookPen,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  User,
  UserPlus,
  Users,
  X,
  Activity,
  FlaskConical,
  Image,
  ListFilter,
  Mail,
  MapPin,
  Pill,
  Printer,
  Save,
  Download,
  Upload,
  Undo2,
  ArrowUpDown,
} from "lucide-react";
import "./surfaces.css";

const glyphs = {
  routing: Route,
  unlock: LockKeyholeOpen,
  "element-plus": LayoutGrid,
  "user-remove": UserMinus,
  "user-tick": UserCheck,
  document: FileText,
  add: Plus,
  "arrow-left": ArrowLeft,
  "arrow-left-2": ChevronLeft,
  "arrow-right": ArrowRight,
  "arrow-down-1": ChevronDown,
  "arrow-down-2": ChevronDown,
  "arrow-up-2": ChevronUp,
  "arrow-right-1": ChevronRight,
  "arrow-right-3": ArrowRight,
  buildings: Building2,
  calendar: CalendarDays,
  "calendar-1": CalendarDays,
  "calendar-tick": CalendarCheck,
  call: Phone,
  camera: Camera,
  chart: ChartColumn,
  "chart-21": ChartColumn,
  check: Check,
  "clipboard-text": ClipboardList,
  clock: Clock,
  "close-circle": CircleX,
  "close-square": X,
  danger: TriangleAlert,
  "document-text": FileText,
  "document-upload": FileUp,
  "edit-2": Pencil,
  edit: Pencil,
  eye: Eye,
  "eye-slash": EyeOff,
  "folder-add": FolderPlus,
  "gallery-slash": ImageOff,
  gallery: Image,
  health: HeartPulse,
  "heart-circle": HeartPulse,
  "home-2": House,
  hospital: Hospital,
  "info-circle": Info,
  lock: LockKeyhole,
  magicpen: NotebookPen,
  minus: Minus,
  "minus-cirlce": CircleMinus,
  more: Ellipsis,
  "more-2": Ellipsis,
  notification: Bell,
  "profile-2user": Users,
  refresh: RefreshCw,
  "rotate-left": Undo2,
  "search-normal": Search,
  "search-normal-1": Search,
  "send-2": Send,
  "setting-2": Settings,
  "shield-tick": ShieldCheck,
  sort: ArrowUpDown,
  "task-square": ClipboardCheck,
  "tick-circle": CircleCheck,
  trash: Trash2,
  user: User,
  "user-add": UserPlus,
  "warning-2": CircleAlert,
  activity: Activity,
  filter: ListFilter,
  location: MapPin,
  sms: Mail,
  printer: Printer,
  save: Save,
  "document-download": Download,
  "document-normal": FileText,
  "arrow-up": Upload,
  lab: FlaskConical,
  medicine: Pill,
};
export function Icon({ name, size = 18, ...props }) {
  if (!name) return null;
  if (isValidElement(name)) return name;
  const Glyph =
    typeof name === "string"
      ? glyphs[name.replace(/^isax(-b)?\s+/, "").replace(/^icon-/, "")] ||
        CircleHelp
      : name;
  return <Glyph size={size} strokeWidth={1.8} aria-hidden="true" {...props} />;
}
export function Card({
  as: Root = "section",
  title,
  subtitle,
  header,
  footer,
  padding = "md",
  variant = "default",
  className = "",
  children,
  ...props
}) {
  return (
    <Root
      className={"v2-panel " + className}
      data-padding={padding}
      data-variant={variant}
      {...props}
    >
      {(header || title) && (
        <header>
          {header || (
            <>
              <h2>{title}</h2>
              {subtitle && <p>{subtitle}</p>}
            </>
          )}
        </header>
      )}
      {children}
      {footer && <footer>{footer}</footer>}
    </Root>
  );
}
export function Avatar({ name = "", src, size = "md", className = "" }) {
  const [failed, setFailed] = useState(null);
  const text = (name || "")
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((x) => x[0])
    .join("")
    .toLocaleUpperCase("vi");
  return (
    <span
      className={"v2-avatar " + className}
      title={name}
      data-size={size}
      data-tint={text.charCodeAt(0) % 4}
    >
      {src && failed !== src ? (
        <img src={src} alt={name} onError={() => setFailed(src)} />
      ) : (
        text || <User size={18} />
      )}
    </span>
  );
}
const names = {
  active: "Hoạt động",
  inactive: "Tạm dừng",
  pending: "Chờ tiếp nhận",
  in_progress: "Đang điều trị",
  completed: "Hoàn thành",
  cancelled: "Đã hủy",
  critical: "Khẩn cấp",
  warning: "Cảnh báo",
  info: "Thông tin",
  teal: "Ổn định",
};
export function Badge({
  children,
  label,
  variant = "neutral",
  dot = false,
  size = "md",
  className = "",
  style,
}) {
  return (
    <span
      className={"v2-label " + className}
      data-tone={variant}
      data-size={size}
      style={style}
    >
      {dot && <i aria-hidden="true" />}
      {label ?? children}
    </span>
  );
}
export function StatusBadge({ variant = "info", label, children, ...props }) {
  return (
    <Badge
      variant={variant}
      label={label ?? children ?? names[variant] ?? "Chưa rõ"}
      {...props}
    />
  );
}
export function Divider({
  orientation = "horizontal",
  label,
  children,
  className = "",
}) {
  return (
    <div
      className={"v2-rule " + className}
      role="separator"
      aria-orientation={orientation}
    >
      {label || children}
    </div>
  );
}
export function NotificationCard({
  id,
  title,
  message,
  time,
  icon = "notification",
  iconVariant,
  iconBg,
  iconColor,
  unread,
  to,
  href,
  onClick,
  showArrow = true,
  standalone,
  className = "",
  ...props
}) {
  const Root = to ? Link : href ? "a" : onClick ? "button" : "div";
  return (
    <Root
      {...props}
      {...(to ? { to } : href ? { href } : onClick ? { type: "button" } : {})}
      onClick={onClick}
      id={id ? "notif-" + id : undefined}
      className={"v2-notice " + className}
      data-unread={!!unread}
      data-alone={!!standalone}
    >
      <span style={{ background: iconBg, color: iconColor }}>
        <Icon name={icon} size={20} />
      </span>
      <div>
        {unread && <span className="sr-only">Chưa đọc. </span>}
        <strong>{title}</strong>
        {message && <p>{message}</p>}
        {time && <small>{time}</small>}
      </div>
      {showArrow && <ChevronRight size={16} aria-hidden />}
    </Root>
  );
}
export const NotificationItem = NotificationCard;
