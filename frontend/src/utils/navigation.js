const paths = {
  admin: ["", "records", "users", "topology", "form-builder", "profile", "notifications"],
  doctor: ["", "patients", "profile", "notifications", "prescriptions", "lab-requests", "lesions", "lesion-review", "overview", "history"],
  patient: ["", "records", "notifications", "profile", "screening", "uas7", "diary", "lesions"],
};

export function returnPath(raw, role, fallback = "/" + role) {
  if (!raw?.startsWith("/") || /[\\\s]/.test(raw)) return fallback;
  try {
    const url = new URL(raw, "https://internal.invalid");
    if (url.origin !== "https://internal.invalid" || raw.startsWith("//")) return fallback;
    const [, prefix, ...parts] = url.pathname.split("/");
    const path = parts.join("/");
    if (prefix !== role || !(paths[role]?.includes(path) ||
        (role === "admin" && (/^(users|records)\/\d+$/.test(path) || /^topology\/(branches|departments|rooms)\/\d+$/.test(path))) ||
        (role === "patient" && /^records\/\d+$/.test(path)) ||
        (role === "doctor" && /^patients\/\d+$/.test(path)))) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

export function withSource(target, source = window.location.pathname + window.location.search) {
  return target + (target.includes("?") ? "&" : "?") + "from=" + encodeURIComponent(source);
}

export function pageNumber(value, fallback = 1) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number <= 10000000 ? number : fallback;
}
