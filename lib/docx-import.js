const WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";

function getText(element, localName) {
  return element?.getElementsByTagNameNS(WORD_NS, localName)[0]?.textContent || "";
}

function xmlToHtmlText(value) {
  return String(value).replace(/\u00a0/g, " ").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

async function readZipEntry(buffer, filename) {
  const view = new DataView(buffer);
  let end = -1;
  for (let offset = buffer.byteLength - 22; offset >= Math.max(0, buffer.byteLength - 65_557); offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) { end = offset; break; }
  }
  if (end < 0) throw new Error("This file is not a valid .docx archive.");

  const entries = view.getUint16(end + 10, true);
  let cursor = view.getUint32(end + 16, true);
  for (let index = 0; index < entries; index += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error("The Word archive directory is invalid.");
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, cursor + 46, nameLength));
    if (name === filename) {
      if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error("The Word document entry is invalid.");
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      const bytes = new Uint8Array(buffer, start, compressedSize);
      if (method === 0) return new TextDecoder().decode(bytes);
      if (method !== 8 || typeof DecompressionStream === "undefined") throw new Error("This browser cannot decompress this Word document.");
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new TextDecoder().decode(await new Response(stream).arrayBuffer());
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

function inlineRuns(paragraph, relationships = new Map()) {
  const render = (node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    if (node.localName === "hyperlink") {
      const relationshipId = node.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id")
        || node.getAttribute("r:id")
        || Array.from(node.attributes).find((attribute) => attribute.localName === "id")?.value;
      const target = relationships.get(relationshipId);
      const content = Array.from(node.childNodes).map(render).join("");
      const anchor = node.getAttributeNS(WORD_NS, "anchor") || node.getAttribute("w:anchor");
      const href = target || (anchor ? `#${anchor}` : "");
      return href ? `<a href="${xmlToHtmlText(href)}">${content}</a>` : content;
    }
    if (node.localName !== "r") return Array.from(node.childNodes).map(render).join("");
    const props = node.getElementsByTagNameNS(WORD_NS, "rPr")[0];
    const tags = [];
    if (props?.getElementsByTagNameNS(WORD_NS, "b").length && !props.getElementsByTagNameNS(WORD_NS, "b")[0].hasAttributeNS(WORD_NS, "val")) tags.push("strong");
    if (props?.getElementsByTagNameNS(WORD_NS, "i").length) tags.push("em");
    if (props?.getElementsByTagNameNS(WORD_NS, "u").length) tags.push("u");
    if (props?.getElementsByTagNameNS(WORD_NS, "strike").length || props?.getElementsByTagNameNS(WORD_NS, "dstrike").length) tags.push("s");
    let content = "";
    for (const child of node.childNodes) {
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      if (child.localName === "t" || child.localName === "delText") content += xmlToHtmlText(child.textContent);
      else if (child.localName === "tab") content += "&#9;";
      else if (child.localName === "br" || child.localName === "cr") content += "<br>";
      else if (child.localName === "hyperlink" || child.localName === "smartTag" || child.localName === "customXml" || child.localName === "sdt") content += render(child);
    }
    for (const tag of tags) content = `<${tag}>${content}</${tag}>`;
    return content;
  };
  const html = Array.from(paragraph.childNodes).map(render).join("");
  return html || "<br>";
}

function readStyles(xml) {
  const styles = new Map();
  for (const style of xml.getElementsByTagNameNS(WORD_NS, "style")) {
    const id = style.getAttributeNS(WORD_NS, "styleId");
    const name = style.getElementsByTagNameNS(WORD_NS, "name")[0]?.getAttributeNS(WORD_NS, "val") || "";
    const outline = style.getElementsByTagNameNS(WORD_NS, "outlineLvl")[0]?.getAttributeNS(WORD_NS, "val");
    const heading = /heading\s*([1-6])/i.exec(name) || /heading([1-6])/i.exec(id);
    styles.set(id, heading ? Number(heading[1]) : outline !== undefined ? Number(outline) + 1 : 0);
  }
  return styles;
}

function readNumbering(xml) {
  const abstract = new Map();
  for (const item of xml.getElementsByTagNameNS(WORD_NS, "abstractNum")) {
    const id = item.getAttributeNS(WORD_NS, "abstractNumId");
    const levels = new Map();
    for (const level of item.getElementsByTagNameNS(WORD_NS, "lvl")) {
      const index = Number(level.getAttributeNS(WORD_NS, "ilvl") || 0);
      const format = getText(level, "numFmt");
      levels.set(index, format === "bullet" ? "ul" : "ol");
    }
    abstract.set(id, levels);
  }
  const nums = new Map();
  for (const num of xml.getElementsByTagNameNS(WORD_NS, "num")) {
    const abstractId = getText(num, "abstractNumId");
    nums.set(num.getAttributeNS(WORD_NS, "numId"), abstract.get(abstractId) || new Map());
  }
  return nums;
}

function renderTable(table, relationships) {
  const rows = Array.from(table.children).filter((child) => child.localName === "tr").map((row) => {
    const cells = Array.from(row.children).filter((child) => child.localName === "tc").map((cell) => {
      const blocks = Array.from(cell.children).map((child) => renderBlock(child, relationships)).join("");
      return `<td>${blocks}</td>`;
    }).join("");
    return `<tr>${cells}</tr>`;
  }).join("");
  return `<table><tbody>${rows}</tbody></table>`;
}

function renderBlock(node, relationships) {
  if (node.localName === "tbl") return renderTable(node, relationships);
  if (node.localName !== "p") return "";
  return `<p>${inlineRuns(node, relationships)}</p>`;
}

function readRelationships(xml) {
  const relationships = new Map();
  if (!xml) return relationships;
  const entries = [...xml.getElementsByTagNameNS(REL_NS, "Relationship"), ...xml.getElementsByTagName("Relationship")];
  for (const relationship of new Set(entries)) {
    const id = relationship.getAttribute("Id") || relationship.getAttribute("id");
    const target = relationship.getAttribute("Target") || relationship.getAttribute("target");
    if (id && target) relationships.set(id, target);
  }
  return relationships;
}

function normalizedLinkText(value) {
  return String(value || "").replace(/[\u00a0\s]+/g, " ").trim();
}

function restoreDocumentHyperlinks(html, documentXml, relationships) {
  const parsedHtml = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const paragraphNodes = Array.from(documentXml.getElementsByTagNameNS(WORD_NS, "p"));
  const htmlParagraphs = Array.from(parsedHtml.body.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li"));
  const links = Array.from(documentXml.getElementsByTagNameNS(WORD_NS, "hyperlink"));

  for (const link of links) {
    const id = link.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id")
      || link.getAttribute("r:id")
      || Array.from(link.attributes).find((attribute) => attribute.localName === "id")?.value;
    const href = relationships.get(id) || (link.getAttributeNS(WORD_NS, "anchor") ? `#${link.getAttributeNS(WORD_NS, "anchor")}` : "");
    const label = normalizedLinkText(link.textContent);
    if (!href || !label) continue;

    let xmlParagraph = link.parentElement;
    while (xmlParagraph && xmlParagraph.localName !== "p") xmlParagraph = xmlParagraph.parentElement;
    const paragraphIndex = paragraphNodes.indexOf(xmlParagraph);
    const paragraph = paragraphIndex >= 0 ? htmlParagraphs[paragraphIndex] : null;
    if (!paragraph) continue;

    const fullText = paragraph.textContent;
    const earlierMatchingLinks = links.slice(0, links.indexOf(link)).filter((previous) => {
      if (normalizedLinkText(previous.textContent) !== label) return false;
      let previousParagraph = previous.parentElement;
      while (previousParagraph && previousParagraph.localName !== "p") previousParagraph = previousParagraph.parentElement;
      const previousId = previous.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || previous.getAttribute("r:id");
      return previousParagraph === xmlParagraph && relationships.get(previousId) === href;
    }).length;
    const matchingAnchors = Array.from(paragraph.querySelectorAll("a")).filter((anchor) =>
      normalizedLinkText(anchor.textContent) === label && anchor.getAttribute("href") === href
    );
    if (matchingAnchors.length > earlierMatchingLinks) continue;

    let start = -1;
    let searchFrom = 0;
    for (let occurrence = 0; occurrence <= earlierMatchingLinks; occurrence += 1) {
      start = fullText.indexOf(link.textContent.replace(/\u00a0/g, " "), searchFrom);
      while (start >= 0) {
        const before = fullText[start - 1] || "";
        const after = fullText[start + link.textContent.length] || "";
        const startsWithWord = /^[\p{L}\p{N}_]/u.test(label);
        const endsWithWord = /[\p{L}\p{N}_]$/u.test(label);
        if ((!startsWithWord || !/[\p{L}\p{N}_]/u.test(before))
          && (!endsWithWord || !/[\p{L}\p{N}_]/u.test(after))) break;
        start = fullText.indexOf(link.textContent.replace(/\u00a0/g, " "), start + 1);
      }
      if (start < 0) break;
      searchFrom = start + link.textContent.replace(/\u00a0/g, " ").length;
    }
    if (start < 0) continue;
    const end = start + link.textContent.length;
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    let node;
    let position = 0;
    let startNode = null;
    let endNode = null;
    let startOffset = 0;
    let endOffset = 0;
    while ((node = walker.nextNode())) {
      const nextPosition = position + node.textContent.length;
      if (!startNode && start >= position && start < nextPosition) {
        startNode = node;
        startOffset = start - position;
      }
      if (end > position && end <= nextPosition) {
        endNode = node;
        endOffset = end - position;
        break;
      }
      position = nextPosition;
    }
    if (!startNode || !endNode) continue;
    const range = document.createRange();
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);
    const anchor = document.createElement("a");
    anchor.setAttribute("href", href);
    anchor.append(range.extractContents());
    range.insertNode(anchor);
  }

  return parsedHtml.body.innerHTML;
}

export async function convertDocxToHtml(file) {
  if (file.size > 40 * 1024 * 1024) throw new Error("Word documents must be smaller than 40 MB.");
  const buffer = await file.arrayBuffer();
  const [documentXml, stylesXml, numberingXml, relationshipsXml] = await Promise.all([
    readZipEntry(buffer, "word/document.xml"),
    readZipEntry(buffer, "word/styles.xml"),
    readZipEntry(buffer, "word/numbering.xml"),
    readZipEntry(buffer, "word/_rels/document.xml.rels"),
  ]);
  if (!documentXml) throw new Error("The Word document has no readable body.");
  const parseXml = (source, label) => {
    if (!source) return null;
    const parsed = new DOMParser().parseFromString(source, "application/xml");
    if (parsed.querySelector("parsererror")) throw new Error(`The Word ${label} XML is malformed.`);
    return parsed;
  };
  const xml = parseXml(documentXml, "document");
  const styles = readStyles(parseXml(stylesXml, "styles") || new DOMParser().parseFromString("<root/>", "application/xml"));
  const numbering = readNumbering(parseXml(numberingXml, "numbering") || new DOMParser().parseFromString("<root/>", "application/xml"));
  const relationships = readRelationships(parseXml(relationshipsXml, "relationships"));
  const body = xml.getElementsByTagNameNS(WORD_NS, "body")[0];
  if (!body) throw new Error("No document body was found in this .docx file.");

  let html = "";
  let activeList = "";
  const closeList = () => { if (activeList) html += `</${activeList}>`; activeList = ""; };
  for (const node of body.children) {
    if (node.localName !== "p") {
      closeList();
      if (node.localName === "sdt" || node.localName === "customXml") {
        const content = node.getElementsByTagNameNS(WORD_NS, "sdtContent")[0] || node;
        for (const nested of content.children) html += renderBlock(nested, relationships);
      } else {
        html += renderBlock(node, relationships);
      }
      continue;
    }
    const properties = node.getElementsByTagNameNS(WORD_NS, "pPr")[0];
    const styleId = properties?.getElementsByTagNameNS(WORD_NS, "pStyle")[0]?.getAttributeNS(WORD_NS, "val") || "";
    const headingLevel = styles.get(styleId) || (/^Heading([1-6])$/i.exec(styleId)?.[1] && Number(/^Heading([1-6])$/i.exec(styleId)[1])) || 0;
    const numPr = properties?.getElementsByTagNameNS(WORD_NS, "numPr")[0];
    const numId = numPr?.getElementsByTagNameNS(WORD_NS, "numId")[0]?.getAttributeNS(WORD_NS, "val");
    if (numId && numId !== "0") {
      const level = Number(numPr.getElementsByTagNameNS(WORD_NS, "ilvl")[0]?.getAttributeNS(WORD_NS, "val") || 0);
      const listType = numbering.get(numId)?.get(level) || "ul";
      if (activeList !== listType) { closeList(); activeList = listType; html += `<${activeList}>`; }
      html += `<li>${inlineRuns(node)}</li>`;
      continue;
    }
    closeList();
    const content = inlineRuns(node, relationships);
    html += headingLevel ? `<h${Math.min(6, headingLevel)}>${content}</h${Math.min(6, headingLevel)}>` : content === "<br>" ? "<p></p>" : `<p>${content}</p>`;
  }
  closeList();
  const repairedHtml = restoreDocumentHyperlinks(html, xml, relationships);
  return repairedHtml.replace(/\u00a0|&nbsp;|&#0*160;|&#x0*a0;/gi, " ");
}
