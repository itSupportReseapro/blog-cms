export const PAGE_SIZES = {
  LETTER: { label: "Letter", widthMm: 215.9, heightMm: 279.4 },
  TABLOID: { label: "Tabloid", widthMm: 279.4, heightMm: 431.8 },
  LEGAL: { label: "Legal", widthMm: 215.9, heightMm: 355.6 },
  STATEMENT: { label: "Statement", widthMm: 139.7, heightMm: 215.9 },
  EXECUTIVE: { label: "Executive", widthMm: 184.15, heightMm: 266.7 },
  A3: { label: "A3", widthMm: 297, heightMm: 420 },
  A4: { label: "A4", widthMm: 210, heightMm: 297 },
  A5: { label: "A5", widthMm: 148, heightMm: 210 },
  B4_JIS: { label: "B4 (JIS)", widthMm: 257, heightMm: 364 },
  B5_JIS: { label: "B5 (JIS)", widthMm: 182, heightMm: 257 },
};

export const PAGE_SIZE_OPTIONS = [
  ...Object.entries(PAGE_SIZES).map(([value, preset]) => ({ value, label: preset.label })),
  { value: "CUSTOM", label: "Custom" },
];

export function pageDimensions(layout) {
  if (layout.size !== "CUSTOM" && !Object.hasOwn(PAGE_SIZES, layout.size)) throw new Error(`Unsupported page size: ${layout.size}`);
  if (layout.orientation && !["portrait", "landscape"].includes(layout.orientation)) throw new Error(`Unsupported page orientation: ${layout.orientation}`);
  const preset = PAGE_SIZES[layout.size];
  const widthMm = layout.widthMm ?? preset?.widthMm ?? PAGE_SIZES.A4.widthMm;
  const heightMm = layout.heightMm ?? preset?.heightMm ?? PAGE_SIZES.A4.heightMm;
  if (!Number.isFinite(widthMm) || !Number.isFinite(heightMm) || widthMm <= 0 || heightMm <= 0) {
    throw new Error("Page width and height must be positive finite numbers.");
  }
  return layout.orientation === "landscape"
    ? { widthMm: heightMm, heightMm: widthMm }
    : { widthMm, heightMm };
}

function spacer(ownerDocument, height, tag = "div") {
  const element = ownerDocument.createElement(tag);
  element.setAttribute("data-re-page-break", "");
  element.setAttribute("contenteditable", "false");
  element.setAttribute("aria-hidden", "true");
  element.style.height = `${Math.max(0, height)}px`;
  return element;
}

export function removeEditorPageBreaks(root) {
  root.querySelectorAll("[data-re-page-break]").forEach((element) => element.remove());
  root.normalize();
}

// Page breaks are editor decorations, not manuscript nodes or hard breaks.
export function paginateEditor(root, heightMm) {
  const ownerDocument = root.ownerDocument;
  removeEditorPageBreaks(root);
  root.querySelectorAll("[data-re-page-image]").forEach((image) => {
    image.style.maxHeight = image.getAttribute("data-re-page-image");
    image.removeAttribute("data-re-page-image");
  });
  const style = getComputedStyle(root);
  const pageHeight = heightMm * 96 / 25.4;
  const gap = parseFloat(style.getPropertyValue("--re-page-gap")) || 24;
  const topPadding = parseFloat(style.paddingTop) || 0;
  const bottomPadding = parseFloat(style.paddingBottom) || 0;
  const width = parseFloat(style.width);
  const horizontalPadding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  if (Number.isFinite(width) && width <= horizontalPadding) throw new Error("The page is too narrow for the editor margins.");
  const usableHeight = pageHeight - topPadding - bottomPadding;
  if (usableHeight <= 0) throw new Error("The page is too small for the editor margins.");
  const stride = pageHeight + gap;
  const origin = root.getBoundingClientRect().top;
  const boundsAt = (top) => {
    const index = Math.max(0, Math.floor(top / stride));
    return { top: index * stride + topPadding, bottom: index * stride + pageHeight - bottomPadding, next: (index + 1) * stride + topPadding };
  };
  const relativeRect = (element) => {
    const rect = element.getBoundingClientRect();
    return { top: rect.top - origin, bottom: rect.bottom - origin, height: rect.height };
  };
  const moveBefore = (element, target) => {
    const marker = spacer(ownerDocument, target - relativeRect(element).top);
    element.before(marker);
    marker.style.height = `${Math.max(0, parseFloat(marker.style.height) + target - relativeRect(element).top)}px`;
  };

  const paginateInline = (element) => {
    const leaves = [];
    const collect = (node) => {
      if (node.nodeType === 3) {
        if (node.nodeValue.length) leaves.push(node);
        return;
      }
      if (node.nodeType !== 1 || node.hasAttribute("data-re-page-break")) return;
      if (node.getAttribute("data-re-node") === "equation" || node.tagName === "BR") {
        leaves.push(node);
        return;
      }
      Array.from(node.childNodes).forEach(collect);
    };
    Array.from(element.childNodes).forEach(collect);
    for (const leaf of leaves) {
      let node = leaf;
      while (node) {
        const range = ownerDocument.createRange();
        range.selectNodeContents(node);
        const rects = (node.nodeType === 3 ? Array.from(range.getClientRects()) : [node.getBoundingClientRect()]).filter((rect) => rect.height > 0);
        const overflow = rects.find((rect) => {
          const top = rect.top - origin;
          const bounds = boundsAt(top);
          return top < bounds.top - 0.5 || rect.bottom - origin > bounds.bottom + 0.5;
        });
        if (!overflow) break;
        if (overflow.height > usableHeight) throw new Error("A text line is taller than the selected page.");
        const lineTop = overflow.top - origin;
        const bounds = boundsAt(lineTop);
        const target = lineTop < bounds.top - 0.5 ? bounds.top : bounds.next;
        let offset = 0;
        if (node.nodeType === 3) {
          let low = 0;
          let high = node.nodeValue.length;
          while (low < high) {
            const middle = Math.floor((low + high) / 2);
            range.setStart(node, middle);
            range.setEnd(node, middle + 1);
            const rect = range.getBoundingClientRect();
            if (rect.top >= overflow.top - 0.5) high = middle;
            else low = middle + 1;
          }
          offset = low;
          if (offset >= node.nodeValue.length) break;
        }
        const marker = spacer(ownerDocument, target - lineTop, "span");
        if (node.nodeType === 3) {
          const tail = node.splitText(offset);
          tail.before(marker);
          node = tail;
        } else {
          node.before(marker);
        }
        const after = ownerDocument.createRange();
        if (node.nodeType === 3) {
          after.setStart(node, 0);
          after.setEnd(node, Math.min(1, node.nodeValue.length));
        } else after.selectNode(node);
        const actualTop = after.getBoundingClientRect().top - origin;
        marker.style.height = `${Math.max(0, parseFloat(marker.style.height) + target - actualTop)}px`;
        if (after.getBoundingClientRect().top - origin < target - 0.5) {
          throw new Error("Unable to fit an editor page break in this content.");
        }
      }
    }
  };

  const placeBlock = (element) => {
    let rect = relativeRect(element);
    if (element.tagName === "FIGURE" && rect.height > usableHeight) {
      const image = element.querySelector("img");
      if (image) {
        image.setAttribute("data-re-page-image", image.style.maxHeight);
        image.style.maxHeight = `${Math.max(1, usableHeight - (rect.height - relativeRect(image).height))}px`;
        rect = relativeRect(element);
      }
    }
    const bounds = boundsAt(rect.top);
    if (rect.top < bounds.top - 0.5) moveBefore(element, bounds.top);
    else if (rect.height <= usableHeight && rect.bottom > bounds.bottom + 0.5) moveBefore(element, bounds.next);
    else if (rect.height > usableHeight) {
      if (rect.top > bounds.top + 0.5) moveBefore(element, bounds.next);
      paginateInline(element);
    }
  };

  for (const block of Array.from(root.children)) {
    if (block.tagName === "TABLE") {
      for (const row of Array.from(block.rows)) {
        const rect = relativeRect(row);
        const bounds = boundsAt(rect.top);
        const target = rect.top < bounds.top - 0.5
          ? bounds.top
          : rect.bottom > bounds.bottom + 0.5 && rect.top > bounds.top + 0.5 ? bounds.next : rect.top;
        if (target > rect.top + 0.5) {
          Array.from(row.cells).forEach((cell) => cell.prepend(spacer(ownerDocument, target - rect.top, "span")));
        }
        if (rect.height > usableHeight) Array.from(row.cells).forEach(paginateInline);
      }
    } else if (block.tagName === "UL" || block.tagName === "OL") {
      Array.from(block.children).filter((child) => child.tagName === "LI").forEach(placeBlock);
    } else placeBlock(block);
  }
  const end = Math.max(topPadding, ...Array.from(root.children)
    .filter((element) => !element.hasAttribute("data-re-page-break"))
    .map((element) => relativeRect(element).bottom));
  const count = Math.max(1, Math.ceil((end + bottomPadding + gap - 0.5) / stride));
  root.style.setProperty("--re-page-count", String(count));
  root.dataset.pageCount = String(count);
  return count;
}
