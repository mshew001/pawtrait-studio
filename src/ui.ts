export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | boolean | null | undefined> = {},
  children: Array<Node | string | null | undefined | false> = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = String(value);
    else if (value === true) node.setAttribute(key, "");
    else node.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

export function svgEl(name: "ring", score: number): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 120 120");
  svg.setAttribute("class", "score-ring");
  svg.setAttribute("aria-hidden", "true");
  const radius = 48;
  const circ = 2 * Math.PI * radius;
  const track = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  track.setAttribute("cx", "60");
  track.setAttribute("cy", "60");
  track.setAttribute("r", String(radius));
  track.setAttribute("class", "ring-track");
  const value = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  value.setAttribute("cx", "60");
  value.setAttribute("cy", "60");
  value.setAttribute("r", String(radius));
  value.setAttribute("class", `ring-value ${name}`);
  value.setAttribute("stroke-dasharray", circ.toFixed(2));
  value.setAttribute("stroke-dashoffset", (circ * (1 - Math.min(100, Math.max(0, score)) / 100)).toFixed(2));
  svg.append(track, value);
  return svg;
}

export function moneyBar(parts: Array<{ label: string; cents: number; className: string }>, total: number): HTMLElement {
  const row = el("div", { class: "money-bar" });
  for (const part of parts) {
    const width = total > 0 ? Math.max(0, (part.cents / total) * 100) : 0;
    if (width <= 0) continue;
    row.append(el("span", { class: part.className, style: `width:${width}%` }, [part.label]));
  }
  return row;
}
