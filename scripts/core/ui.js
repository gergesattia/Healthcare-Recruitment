const bannerClass = "medlink-data-feedback";

export function feedback(message, isError = false) {
  let banner = document.querySelector(`.${bannerClass}`);
  if (!banner) {
    banner = document.createElement("div");
    banner.className = bannerClass;
    banner.setAttribute("role", isError ? "alert" : "status");
    banner.setAttribute("aria-live", "polite");
    banner.style.cssText = "margin:16px auto;max-width:1200px;padding:12px 16px;border-radius:8px;font:14px/1.5 system-ui,sans-serif";
    const header = document.querySelector("header");
    if (header?.parentElement) header.insertAdjacentElement("afterend", banner);
    else document.body.prepend(banner);
  }
  banner.textContent = message;
  banner.setAttribute("role", isError ? "alert" : "status");
  banner.style.color = isError ? "#8f1d16" : "#14532d";
  banner.style.background = isError ? "#fff0ee" : "#dcfce7";
  banner.style.border = `1px solid ${isError ? "#f2c4bf" : "#b7e4c4"}`;
  banner.hidden = false;
}

export function setFeedback(element, message, isError = false) {
  if (!element) return;
  element.textContent = message;
  element.hidden = false;
  element.style.color = isError ? "#8f1d16" : "#14532d";
}

export function showEmpty(container, message) {
  if (!container) return;
  container.replaceChildren();
  const empty = document.createElement("p");
  empty.className = "font-body text-body-md text-light-on-surface-variant";
  empty.textContent = message;
  container.append(empty);
}

export function formatMoney(minimum, maximum, currency = "EGP") {
  if (minimum == null && maximum == null) return "Salary negotiable";
  const format = (amount) => Number(amount).toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (minimum != null && maximum != null) return `${format(minimum)} – ${format(maximum)} ${currency}`;
  return `${format(minimum ?? maximum)} ${currency}`;
}

export function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function createText(tag, className, value) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value == null ? "" : String(value);
  return element;
}

export function createAppliedBadge(status = "applied") {
  const label = status === "applied" ? "Applied" : `Applied • ${status.replaceAll("_", " ")}`;
  const badge = document.createElement("span");
  badge.dataset.appliedBadge = "1";
  badge.className = "inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm";
  badge.append(
    createText("span", "material-symbols-outlined text-body-md", "check_circle"),
    createText("span", "", label),
  );
  return badge;
}

export function addEmptyMessage(container, message) {
  if (!container) return;
  container.append(createText("p", "font-body text-body-md text-light-on-surface-variant", message));
}
