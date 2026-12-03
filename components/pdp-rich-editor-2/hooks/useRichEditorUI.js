import { useRef, useState } from "react";

export default function useRichEditorUI() {
  const linkInputRef = useRef(null);
  const tableRowsInputRef = useRef(null);
  const tableColsInputRef = useRef(null);

  const [linkUI, setLinkUI] = useState({ open: false, href: "", x: 0, y: 0 });
  const [tableUI, setTableUI] = useState({ open: false, rows: 2, cols: 2, x: 0, y: 0 });

  const [imageUI, setImageUI] = useState({
    open: false,
    editingId: null,
    file: null,
    src: "",
    alt: "",
    caption: "",
    width: 780,
    align: "center",
    wrap: "break-text",
    uploading: false,
    error: "",
  });

  const [equationUI, setEquationUI] = useState({
    open: false,
    editingId: null,
    source: "",
    display: "inline",
    ast: {
      type: "row",
      children: [],
    },
  });

  const [symbolUI, setSymbolUI] = useState({
    open: false,
    search: "",
    category: "Greek",
    x: 0,
    y: 0,
  });

  const [format, setFormat] = useState("p");
  const [align, setAlignState] = useState("left");
  const [paragraphLayout, setParagraphLayout] = useState({
    paragraphIndentLeftMm: 0,
    paragraphIndentRightMm: 0,
    paragraphFirstLineIndentMm: 0,
    paragraphSpacingBeforePt: 0,
    paragraphSpacingAfterPt: 8,
  });
  const [color, setColorState] = useState("#111827");
  const [highlight, setHighlightState] = useState("#fef3c7");
  const [fontSize, setFontSizeState] = useState("16px");
  const [fontFamily, setFontFamilyState] = useState("__profile__");
  const [textCase, setTextCaseState] = useState("__profile__");
  const [activeMarks, setActiveMarks] = useState({
    b: false,
    i: false,
    u: false,
    s: false,
    sub: false,
    sup: false,
    a: false,
  });
  const [wordCount, setWordCount] = useState(0);

  return {
    // Refs
    linkInputRef,
    tableRowsInputRef,
    tableColsInputRef,

    // Link UI
    linkUI,
    setLinkUI,

    // Table UI
    tableUI,
    setTableUI,

    // Media & Symbols UI
    imageUI,
    setImageUI,
    equationUI,
    setEquationUI,
    symbolUI,
    setSymbolUI,

    // Format/Alignment
    format,
    setFormat,
    align,
    setAlignState,
    paragraphLayout,
    setParagraphLayout,
    color,
    setColorState,
    highlight,
    setHighlightState,
    fontSize,
    setFontSizeState,
    fontFamily,
    setFontFamilyState,
    textCase,
    setTextCaseState,
    activeMarks,
    setActiveMarks,
    wordCount,
    setWordCount,
  };
}
