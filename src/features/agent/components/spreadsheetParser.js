import JSZip from "jszip";

const MAX_SHEETS = 30;
const MAX_PARSED_ROWS = 2000;
const MAX_DISPLAY_ROWS = 500;
const MAX_DISPLAY_COLS = 60;
const MAX_ENTRY_BYTES = 20 * 1024 * 1024;
const MAX_FORMULA_DEPTH = 12;

export const SPREADSHEET_MAX_DISPLAY_ROWS = MAX_DISPLAY_ROWS;

const BUILTIN_NUM_FMTS = {
    0: "General",
    1: "0",
    2: "0.00",
    3: "#,##0",
    4: "#,##0.00",
    9: "0%",
    10: "0.00%",
    14: "yyyy-mm-dd",
    15: "d-mmm-yy",
    16: "d-mmm",
    17: "mmm-yy",
    18: "h:mm AM/PM",
    19: "h:mm:ss AM/PM",
    20: "h:mm",
    21: "h:mm:ss",
    22: "yyyy-mm-dd h:mm",
    37: "#,##0",
    38: "#,##0",
    39: "#,##0.00",
    40: "#,##0.00",
    45: "mm:ss",
    46: "[h]:mm:ss",
    47: "mmss.0",
    49: "@",
};

const DATE_FMT_RE = /(?:^|[^a-z])(y{2,4}|m{1,5}|d{1,4}|h{1,2}|s{1,2})(?:[^a-z]|$)/i;
const SAFE_HEX_RE = /^[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/;

const childElements = (node, localName) => {
    const out = [];
    if (!node?.childNodes) return out;
    for (let i = 0; i < node.childNodes.length; i += 1) {
        const child = node.childNodes[i];
        if (child.nodeType === 1 && child.localName === localName) {
            out.push(child);
        }
    }
    return out;
};

const firstChild = (node, localName) => childElements(node, localName)[0] || null;

const getAttr = (node, name) => {
    if (!node?.attributes) return "";
    if (node.getAttribute) {
        const direct = node.getAttribute(name);
        if (direct !== null && direct !== "") return direct;
    }
    for (let i = 0; i < node.attributes.length; i += 1) {
        const attr = node.attributes[i];
        if (attr.localName === name || attr.name === name) return attr.value;
    }
    return "";
};

const parseXml = (xmlText) => {
    const doc = new DOMParser().parseFromString(xmlText, "application/xml");
    if (doc.getElementsByTagName("parsererror").length > 0) {
        throw new Error("INVALID_XML");
    }
    return doc.documentElement;
};

const readZipText = async (zip, path) => {
    const entry = zip.file(path);
    if (!entry) return null;
    const uncompressed = entry._data?.uncompressedSize;
    if (typeof uncompressed === "number" && uncompressed > MAX_ENTRY_BYTES) {
        throw new Error("ENTRY_TOO_LARGE");
    }
    const text = await entry.async("string");
    if (text.length > MAX_ENTRY_BYTES) {
        throw new Error("ENTRY_TOO_LARGE");
    }
    return text;
};

const normalizeZipPath = (baseDir, target) => {
    const raw = String(target || "").replace(/\\/g, "/");
    if (!raw) return null;
    const joined = raw.startsWith("/") ? raw.slice(1) : `${baseDir}${raw}`;
    const parts = [];
    for (const seg of joined.split("/")) {
        if (!seg || seg === ".") continue;
        if (seg === "..") {
            if (parts.length === 0) return null;
            parts.pop();
        } else {
            parts.push(seg);
        }
    }
    return parts.join("/");
};

export function columnLetters(index) {
    let n = index + 1;
    let out = "";
    while (n > 0) {
        const rem = (n - 1) % 26;
        out = String.fromCharCode(65 + rem) + out;
        n = Math.floor((n - 1) / 26);
    }
    return out;
}

export function columnIndex(letters) {
    let idx = 0;
    const upper = String(letters || "").toUpperCase();
    for (let i = 0; i < upper.length; i += 1) {
        const code = upper.charCodeAt(i);
        if (code < 65 || code > 90) return -1;
        idx = idx * 26 + (code - 64);
    }
    return idx - 1;
}

const parseCellRef = (ref) => {
    const match = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(String(ref || "").trim());
    if (!match) return null;
    const col = columnIndex(match[1]);
    const row = Number(match[2]) - 1;
    if (col < 0 || row < 0 || !Number.isFinite(row)) return null;
    return { row, col };
};

const safeHexColor = (raw) => {
    const value = String(raw || "").trim();
    if (!SAFE_HEX_RE.test(value)) return "";
    if (value.length === 8) {
        const alpha = value.slice(0, 2).toUpperCase();
        if (alpha === "00") return "";
        return `#${value.slice(2).toUpperCase()}`;
    }
    return `#${value.toUpperCase()}`;
};

const isNearWhite = (hex) => {
    if (!hex || hex.length !== 7) return true;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return r >= 250 && g >= 250 && b >= 250;
};

const luminance = (hex) => {
    if (!hex || hex.length !== 7) return 1;
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const extractSharedStrings = (root) => {
    if (!root) return [];
    const items = childElements(root, "si");
    return items.map((si) => {
        // Ignore East Asian phonetic runs (<rPh>) so text is never duplicated.
        const directT = firstChild(si, "t");
        if (directT) return directT.textContent || "";
        return childElements(si, "r")
            .map((run) => firstChild(run, "t")?.textContent || "")
            .join("");
    });
};

const extractStyles = (root) => {
    const customFmts = {};
    const fills = [];
    const fonts = [];
    const xfs = [];
    if (!root) return { customFmts, fills, fonts, xfs };

    const numFmtsEl = firstChild(root, "numFmts");
    for (const fmt of childElements(numFmtsEl, "numFmt")) {
        const id = Number(getAttr(fmt, "numFmtId"));
        const code = getAttr(fmt, "formatCode");
        if (Number.isFinite(id) && code) customFmts[id] = code;
    }

    const fillsEl = firstChild(root, "fills");
    for (const fill of childElements(fillsEl, "fill")) {
        const pattern = firstChild(fill, "patternFill");
        const patternType = getAttr(pattern, "patternType");
        let bg = "";
        if (pattern && patternType && patternType !== "none") {
            const fg = firstChild(pattern, "fgColor");
            const color = safeHexColor(getAttr(fg, "rgb"));
            if (color && !isNearWhite(color)) bg = color;
        }
        fills.push(bg);
    }

    const fontsEl = firstChild(root, "fonts");
    for (const font of childElements(fontsEl, "font")) {
        const bold = Boolean(firstChild(font, "b"));
        const colorEl = firstChild(font, "color");
        const color = safeHexColor(getAttr(colorEl, "rgb"));
        fonts.push({ bold, color });
    }

    const cellXfsEl = firstChild(root, "cellXfs");
    for (const xf of childElements(cellXfsEl, "xf")) {
        const numFmtId = Number(getAttr(xf, "numFmtId")) || 0;
        const fillId = Number(getAttr(xf, "fillId")) || 0;
        const fontId = Number(getAttr(xf, "fontId")) || 0;
        const alignment = firstChild(xf, "alignment");
        const horizontal = getAttr(alignment, "horizontal");
        xfs.push({
            numFmtId,
            fmtCode: customFmts[numFmtId] || BUILTIN_NUM_FMTS[numFmtId] || "General",
            fill: fills[fillId] || "",
            font: fonts[fontId] || { bold: false, color: "" },
            horizontal,
        });
    }
    return { customFmts, fills, fonts, xfs };
};

const pad2 = (n) => String(n).padStart(2, "0");

const formatExcelDate = (serial, fmtCode, date1904) => {
    if (!Number.isFinite(serial)) return String(serial);
    const wholeDays = Math.floor(serial);
    const frac = serial - wholeDays;
    // Excel 1900 epoch intentionally treats 1900 as a leap year (serial 60 = 1900-02-29).
    const baseMs = date1904
        ? Date.UTC(1904, 0, 1)
        : Date.UTC(1899, 11, 30);
    const dayOffset = date1904 ? wholeDays : wholeDays >= 60 ? wholeDays : wholeDays + 1;
    const ms = baseMs + Math.round(dayOffset * 86400000 + frac * 86400000);
    const dt = new Date(ms);
    if (Number.isNaN(dt.getTime())) return String(serial);
    const y = dt.getUTCFullYear();
    const m = pad2(dt.getUTCMonth() + 1);
    const d = pad2(dt.getUTCDate());
    const hh = pad2(dt.getUTCHours());
    const mm = pad2(dt.getUTCMinutes());
    const ss = pad2(dt.getUTCSeconds());
    const wantsTime = /[hs]/i.test(fmtCode.replace(/"[^"]*"/g, ""));
    const wantsDate = /[yd]/i.test(fmtCode.replace(/"[^"]*"/g, ""));
    if (wantsDate && wantsTime) return `${y}-${m}-${d} ${hh}:${mm}`;
    if (!wantsDate && wantsTime) {
        return /s/i.test(fmtCode) ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
    }
    return `${y}-${m}-${d}`;
};

const isDateFormat = (fmtCode) => {
    if (!fmtCode || fmtCode === "General" || fmtCode === "@") return false;
    const cleaned = fmtCode
        .replace(/"[^"]*"/g, "")
        .replace(/\\./g, "")
        .replace(/\[[^\]]*\]/g, "");
    return DATE_FMT_RE.test(cleaned) && !cleaned.includes("%");
};

const formatNumericValue = (num, fmtCode = "General", date1904 = false) => {
    if (!Number.isFinite(num)) return "";
    const primary = String(fmtCode || "General").split(";")[0];
    if (isDateFormat(primary)) {
        return formatExcelDate(num, primary, date1904);
    }
    if (primary.includes("%")) {
        const dotMatch = /\.([0#]+)/.exec(primary);
        const decimals = dotMatch ? dotMatch[1].length : 0;
        return `${(num * 100).toFixed(decimals)}%`;
    }
    const dotMatch = /\.([0#]+)/.exec(primary);
    const hasComma = primary.includes("#,##") || primary.includes(",0");
    if (dotMatch) {
        const decimals = Math.min(6, dotMatch[1].length);
        return hasComma
            ? num.toLocaleString("en-US", {
                  minimumFractionDigits: decimals,
                  maximumFractionDigits: decimals,
              })
            : num.toFixed(decimals);
    }
    if (hasComma && Number.isInteger(num)) {
        return num.toLocaleString("en-US");
    }
    if (Number.isInteger(num)) return String(num);
    return String(Number(num.toPrecision(12)));
};

const wildcardRegex = (pattern) => {
    const escaped = String(pattern)
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*")
        .replace(/\?/g, ".");
    return new RegExp(`^${escaped}$`, "i");
};

const toNumberOrNull = (val) => {
    if (typeof val === "number") return Number.isFinite(val) ? val : null;
    if (typeof val === "boolean") return val ? 1 : 0;
    if (typeof val === "string") {
        const trimmed = val.trim();
        if (!trimmed) return null;
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
};

const isBlank = (val) => val === null || val === undefined || val === "";

const matchesCriteria = (value, criteria) => {
    if (typeof criteria === "number") {
        const n = toNumberOrNull(value);
        return n !== null && n === criteria;
    }
    if (typeof criteria === "boolean") {
        return Boolean(value) === criteria;
    }
    const text = String(criteria ?? "");
    const opMatch = /^(<=|>=|<>|<|>|=)(.*)$/.exec(text);
    if (opMatch) {
        const [, op, rhsRaw] = opMatch;
        const rhsNum = toNumberOrNull(rhsRaw);
        const lhsNum = toNumberOrNull(value);
        if (op === "<>" && rhsRaw === "") return !isBlank(value);
        if (op === "=" && rhsRaw === "") return isBlank(value);
        if (rhsNum !== null && lhsNum !== null) {
            if (op === "=") return lhsNum === rhsNum;
            if (op === "<>") return lhsNum !== rhsNum;
            if (op === "<") return lhsNum < rhsNum;
            if (op === "<=") return lhsNum <= rhsNum;
            if (op === ">") return lhsNum > rhsNum;
            if (op === ">=") return lhsNum >= rhsNum;
        }
        const lhsStr = isBlank(value) ? "" : String(value).toLowerCase();
        const rhsStr = rhsRaw.toLowerCase();
        if (op === "=") return lhsStr === rhsStr;
        if (op === "<>") return lhsStr !== rhsStr;
        return false;
    }
    if (text === "") return isBlank(value);
    if (text.includes("*") || text.includes("?")) {
        return wildcardRegex(text).test(isBlank(value) ? "" : String(value));
    }
    const critNum = toNumberOrNull(text);
    const valNum = toNumberOrNull(value);
    if (critNum !== null && valNum !== null) return valNum === critNum;
    return String(isBlank(value) ? "" : value).toLowerCase() === text.toLowerCase();
};

const tokenizeFormula = (src) => {
    const tokens = [];
    let i = 0;
    while (i < src.length) {
        const ch = src[i];
        if (/\s/.test(ch)) {
            i += 1;
            continue;
        }
        if (ch === '"') {
            let str = "";
            i += 1;
            while (i < src.length) {
                if (src[i] === '"' && src[i + 1] === '"') {
                    str += '"';
                    i += 2;
                } else if (src[i] === '"') {
                    i += 1;
                    break;
                } else {
                    str += src[i];
                    i += 1;
                }
            }
            tokens.push({ type: "string", value: str });
            continue;
        }
        if (ch === "'") {
            let sheet = "";
            i += 1;
            while (i < src.length) {
                if (src[i] === "'" && src[i + 1] === "'") {
                    sheet += "'";
                    i += 2;
                } else if (src[i] === "'") {
                    i += 1;
                    break;
                } else {
                    sheet += src[i];
                    i += 1;
                }
            }
            if (src[i] === "!") {
                i += 1;
                const refMatch = /^\$?[A-Za-z]+\$?\d+(?::\$?[A-Za-z]+\$?\d+)?/.exec(src.slice(i));
                if (!refMatch) throw new Error("UNSUPPORTED_REF");
                i += refMatch[0].length;
                tokens.push({ type: "ref", sheet, range: refMatch[0] });
                continue;
            }
            throw new Error("UNSUPPORTED_QUOTE");
        }
        const twoChar = src.slice(i, i + 2);
        if (twoChar === "<=" || twoChar === ">=" || twoChar === "<>") {
            tokens.push({ type: "op", value: twoChar });
            i += 2;
            continue;
        }
        if ("+-*/^&=<>(),".includes(ch)) {
            tokens.push({ type: ch === "(" || ch === ")" || ch === "," ? ch : "op", value: ch });
            i += 1;
            continue;
        }
        const sheetRefMatch = /^([A-Za-z0-9_\u4e00-\u9fa5.]+)!(\$?[A-Za-z]+\$?\d+(?::\$?[A-Za-z]+\$?\d+)?)/.exec(src.slice(i));
        if (sheetRefMatch) {
            tokens.push({ type: "ref", sheet: sheetRefMatch[1], range: sheetRefMatch[2] });
            i += sheetRefMatch[0].length;
            continue;
        }
        const numMatch = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?/.exec(src.slice(i));
        if (numMatch) {
            tokens.push({ type: "number", value: Number(numMatch[0]) });
            i += numMatch[0].length;
            continue;
        }
        const rangeMatch = /^\$?[A-Za-z]+\$?\d+:\$?[A-Za-z]+\$?\d+/.exec(src.slice(i));
        if (rangeMatch) {
            tokens.push({ type: "ref", sheet: null, range: rangeMatch[0] });
            i += rangeMatch[0].length;
            continue;
        }
        const identMatch = /^\$?[A-Za-z_][A-Za-z0-9_.$]*/.exec(src.slice(i));
        if (identMatch) {
            const raw = identMatch[0];
            i += raw.length;
            if (src[i] === "(") {
                tokens.push({ type: "fn", value: raw.toUpperCase() });
            } else if (/^TRUE$/i.test(raw)) {
                tokens.push({ type: "bool", value: true });
            } else if (/^FALSE$/i.test(raw)) {
                tokens.push({ type: "bool", value: false });
            } else if (parseCellRef(raw)) {
                tokens.push({ type: "ref", sheet: null, range: raw });
            } else {
                throw new Error("UNSUPPORTED_IDENT");
            }
            continue;
        }
        throw new Error("UNSUPPORTED_TOKEN");
    }
    return tokens;
};

const createFormulaEvaluator = (sheetsByName) => {
    const cache = new Map();
    const active = new Set();

    const readCellValue = (sheetName, row, col, depth) => {
        const sheet = sheetsByName.get(sheetName);
        if (!sheet) throw new Error("MISSING_SHEET");
        const key = `${sheetName}!${row}:${col}`;
        if (cache.has(key)) return cache.get(key);
        const cell = sheet.cellMap.get(`${row}:${col}`);
        if (!cell) return null;
        if (!cell.formula || (cell.hasCachedValue && !isBlank(cell.rawValue))) {
            return cell.rawValue;
        }
        if (active.has(key) || depth >= MAX_FORMULA_DEPTH) throw new Error("CYCLE");
        active.add(key);
        try {
            const value = evalFormula(cell.formula, sheetName, depth + 1);
            cache.set(key, value);
            return value;
        } finally {
            active.delete(key);
        }
    };

    const resolveRange = (refToken, currentSheet, depth) => {
        const targetSheet = refToken.sheet || currentSheet;
        const sheet = sheetsByName.get(targetSheet);
        if (!sheet) throw new Error("MISSING_SHEET");
        const parts = refToken.range.split(":");
        const start = parseCellRef(parts[0]);
        const end = parts[1] ? parseCellRef(parts[1]) : start;
        if (!start || !end) throw new Error("BAD_REF");
        const r0 = Math.min(start.row, end.row);
        const r1 = Math.min(Math.max(start.row, end.row), Math.max(sheet.parsedRows - 1, end.row));
        const c0 = Math.min(start.col, end.col);
        const c1 = Math.max(start.col, end.col);
        if ((r1 - r0 + 1) * (c1 - c0 + 1) > 10000) throw new Error("RANGE_TOO_LARGE");
        const values = [];
        for (let r = r0; r <= r1; r += 1) {
            for (let c = c0; c <= c1; c += 1) {
                values.push(readCellValue(targetSheet, r, c, depth));
            }
        }
        return values;
    };

    const evalFormula = (formula, currentSheet, depth = 0) => {
        const tokens = tokenizeFormula(String(formula || "").replace(/^=/, ""));
        let pos = 0;
        const peek = () => tokens[pos];
        const next = () => tokens[pos++];

        const flatten = (args) => {
            const out = [];
            for (const item of args) {
                if (Array.isArray(item)) out.push(...item);
                else out.push(item);
            }
            return out;
        };

        const scalar = (val) => (Array.isArray(val) ? val[0] : val);

        const parseExpr = () => parseCompare();

        const parseCompare = () => {
            let left = parseConcat();
            while (peek()?.type === "op" && ["=", "<>", "<", "<=", ">", ">="].includes(peek().value)) {
                const op = next().value;
                const right = parseConcat();
                const l = scalar(left);
                const r = scalar(right);
                const ln = toNumberOrNull(l);
                const rn = toNumberOrNull(r);
                if (ln !== null && rn !== null) {
                    if (op === "=") left = ln === rn;
                    else if (op === "<>") left = ln !== rn;
                    else if (op === "<") left = ln < rn;
                    else if (op === "<=") left = ln <= rn;
                    else if (op === ">") left = ln > rn;
                    else left = ln >= rn;
                } else {
                    const ls = isBlank(l) ? "" : String(l).toLowerCase();
                    const rs = isBlank(r) ? "" : String(r).toLowerCase();
                    if (op === "=") left = ls === rs;
                    else if (op === "<>") left = ls !== rs;
                    else if (op === "<") left = ls < rs;
                    else if (op === "<=") left = ls <= rs;
                    else if (op === ">") left = ls > rs;
                    else left = ls >= rs;
                }
            }
            return left;
        };

        const parseConcat = () => {
            let left = parseAdd();
            while (peek()?.type === "op" && peek().value === "&") {
                next();
                const right = parseAdd();
                left = `${isBlank(scalar(left)) ? "" : scalar(left)}${isBlank(scalar(right)) ? "" : scalar(right)}`;
            }
            return left;
        };

        const parseAdd = () => {
            let left = parseMul();
            while (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
                const op = next().value;
                const right = parseMul();
                const ln = toNumberOrNull(scalar(left)) ?? 0;
                const rn = toNumberOrNull(scalar(right)) ?? 0;
                left = op === "+" ? ln + rn : ln - rn;
            }
            return left;
        };

        const parseMul = () => {
            let left = parsePow();
            while (peek()?.type === "op" && (peek().value === "*" || peek().value === "/")) {
                const op = next().value;
                const right = parsePow();
                const ln = toNumberOrNull(scalar(left)) ?? 0;
                const rn = toNumberOrNull(scalar(right)) ?? 0;
                if (op === "/") {
                    if (rn === 0) throw new Error("DIV0");
                    left = ln / rn;
                } else {
                    left = ln * rn;
                }
            }
            return left;
        };

        const parsePow = () => {
            let base = parseUnary();
            if (peek()?.type === "op" && peek().value === "^") {
                next();
                const exp = parseUnary();
                base = Math.pow(toNumberOrNull(scalar(base)) ?? 0, toNumberOrNull(scalar(exp)) ?? 0);
            }
            return base;
        };

        const parseUnary = () => {
            if (peek()?.type === "op" && peek().value === "-") {
                next();
                return -(toNumberOrNull(scalar(parseUnary())) ?? 0);
            }
            if (peek()?.type === "op" && peek().value === "+") {
                next();
                return toNumberOrNull(scalar(parseUnary())) ?? 0;
            }
            return parsePrimary();
        };

        const parsePrimary = () => {
            const tok = next();
            if (!tok) throw new Error("UNEXPECTED_EOF");
            if (tok.type === "number" || tok.type === "string" || tok.type === "bool") return tok.value;
            if (tok.type === "ref") {
                const vals = resolveRange(tok, currentSheet, depth);
                return tok.range.includes(":") ? vals : vals[0];
            }
            if (tok.type === "(") {
                const val = parseExpr();
                if (next()?.type !== ")") throw new Error("EXPECTED_RPAREN");
                return val;
            }
            if (tok.type === "fn") {
                if (next()?.type !== "(") throw new Error("EXPECTED_LPAREN");
                const name = tok.value;
                if (name === "IFERROR") {
                    const startPos = pos;
                    let val;
                    let failed = false;
                    try {
                        val = parseExpr();
                    } catch {
                        failed = true;
                        let nest = 0;
                        pos = startPos;
                        while (pos < tokens.length) {
                            const cur = tokens[pos];
                            if (cur.type === "(") nest += 1;
                            else if (cur.type === ")") {
                                if (nest === 0) break;
                                nest -= 1;
                            } else if (cur.type === "," && nest === 0) break;
                            pos += 1;
                        }
                    }
                    if (peek()?.type === ",") {
                        next();
                        const fallback = parseExpr();
                        if (next()?.type !== ")") throw new Error("EXPECTED_RPAREN");
                        return failed ? scalar(fallback) : scalar(val);
                    }
                    if (next()?.type !== ")") throw new Error("EXPECTED_RPAREN");
                    if (failed) return "";
                    return scalar(val);
                }
                const args = [];
                if (peek()?.type !== ")") {
                    while (true) {
                        args.push(parseExpr());
                        if (peek()?.type === ",") {
                            next();
                            continue;
                        }
                        break;
                    }
                }
                if (next()?.type !== ")") throw new Error("EXPECTED_RPAREN");
                return evalFn(name, args);
            }
            throw new Error("UNEXPECTED_TOKEN");
        };

        const evalFn = (name, args) => {
            switch (name) {
                case "SUM":
                    return flatten(args).reduce((acc, v) => acc + (typeof v === "number" ? v : toNumberOrNull(v) ?? 0), 0);
                case "AVERAGE": {
                    const nums = flatten(args).map((v) => (typeof v === "number" ? v : null)).filter((v) => v !== null);
                    if (nums.length === 0) throw new Error("DIV0");
                    return nums.reduce((a, b) => a + b, 0) / nums.length;
                }
                case "COUNT":
                    return flatten(args).filter((v) => typeof v === "number").length;
                case "COUNTA":
                    return flatten(args).filter((v) => !isBlank(v)).length;
                case "MIN": {
                    const nums = flatten(args).map(toNumberOrNull).filter((v) => v !== null);
                    return nums.length ? Math.min(...nums) : 0;
                }
                case "MAX": {
                    const nums = flatten(args).map(toNumberOrNull).filter((v) => v !== null);
                    return nums.length ? Math.max(...nums) : 0;
                }
                case "IF":
                    return scalar(args[0]) ? scalar(args[1] ?? false) : scalar(args[2] ?? false);
                case "ROUND": {
                    const num = toNumberOrNull(scalar(args[0])) ?? 0;
                    const digits = Math.max(-6, Math.min(10, Math.trunc(toNumberOrNull(scalar(args[1])) ?? 0)));
                    const factor = 10 ** digits;
                    return Math.round(num * factor) / factor;
                }
                case "ABS":
                    return Math.abs(toNumberOrNull(scalar(args[0])) ?? 0);
                case "LEN":
                    return isBlank(scalar(args[0])) ? 0 : String(scalar(args[0])).length;
                case "CONCAT":
                case "CONCATENATE":
                    return flatten(args).map((v) => (isBlank(v) ? "" : String(v))).join("");
                case "COUNTIF": {
                    const range = Array.isArray(args[0]) ? args[0] : [args[0]];
                    const crit = scalar(args[1]);
                    return range.filter((v) => matchesCriteria(v, crit)).length;
                }
                case "COUNTIFS": {
                    if (args.length < 2 || args.length % 2 !== 0) throw new Error("BAD_ARGS");
                    const pairs = [];
                    for (let i = 0; i < args.length; i += 2) {
                        pairs.push({
                            range: Array.isArray(args[i]) ? args[i] : [args[i]],
                            crit: scalar(args[i + 1]),
                        });
                    }
                    const len = pairs[0].range.length;
                    let total = 0;
                    for (let idx = 0; idx < len; idx += 1) {
                        if (pairs.every((p) => matchesCriteria(p.range[idx], p.crit))) total += 1;
                    }
                    return total;
                }
                case "SUMIF": {
                    const range = Array.isArray(args[0]) ? args[0] : [args[0]];
                    const crit = scalar(args[1]);
                    const sumRange = args[2] ? (Array.isArray(args[2]) ? args[2] : [args[2]]) : range;
                    let total = 0;
                    for (let idx = 0; idx < range.length; idx += 1) {
                        if (matchesCriteria(range[idx], crit)) total += toNumberOrNull(sumRange[idx]) ?? 0;
                    }
                    return total;
                }
                case "SUMIFS": {
                    if (args.length < 3 || args.length % 2 !== 1) throw new Error("BAD_ARGS");
                    const sumRange = Array.isArray(args[0]) ? args[0] : [args[0]];
                    const pairs = [];
                    for (let i = 1; i < args.length; i += 2) {
                        pairs.push({
                            range: Array.isArray(args[i]) ? args[i] : [args[i]],
                            crit: scalar(args[i + 1]),
                        });
                    }
                    let total = 0;
                    for (let idx = 0; idx < sumRange.length; idx += 1) {
                        if (pairs.every((p) => matchesCriteria(p.range[idx], p.crit))) {
                            total += toNumberOrNull(sumRange[idx]) ?? 0;
                        }
                    }
                    return total;
                }
                default:
                    throw new Error("UNSUPPORTED_FN");
            }
        };

        const result = parseExpr();
        if (pos !== tokens.length) throw new Error("TRAILING_TOKENS");
        return scalar(result);
    };

    return { readCellValue, evalFormula };
};

const parseWorksheet = (name, xmlText, sharedStrings, styles, date1904) => {
    const root = parseXml(xmlText);
    const colsEl = firstChild(root, "cols");
    const colWidths = {};
    for (const colEl of childElements(colsEl, "col")) {
        const min = Number(getAttr(colEl, "min")) - 1;
        const max = Number(getAttr(colEl, "max")) - 1;
        const widthChars = Number(getAttr(colEl, "width"));
        if (Number.isFinite(min) && Number.isFinite(max) && Number.isFinite(widthChars) && widthChars > 0) {
            const px = Math.max(64, Math.min(340, Math.round(widthChars * 7.4 + 14)));
            for (let c = Math.max(0, min); c <= Math.min(MAX_DISPLAY_COLS - 1, max); c += 1) {
                colWidths[c] = px;
            }
        }
    }

    const merges = [];
    const mergesEl = firstChild(root, "mergeCells");
    for (const mc of childElements(mergesEl, "mergeCell")) {
        const [a, b] = getAttr(mc, "ref").split(":");
        const start = parseCellRef(a);
        const end = parseCellRef(b || a);
        if (start && end && start.row < MAX_DISPLAY_ROWS && start.col < MAX_DISPLAY_COLS) {
            merges.push({
                r0: Math.min(start.row, end.row),
                c0: Math.min(start.col, end.col),
                r1: Math.min(MAX_DISPLAY_ROWS - 1, Math.max(start.row, end.row)),
                c1: Math.min(MAX_DISPLAY_COLS - 1, Math.max(start.col, end.col)),
            });
        }
    }

    const sheetData = firstChild(root, "sheetData");
    const rowElements = childElements(sheetData, "row");
    const cellMap = new Map();
    let totalRows = 0;
    let totalCols = 0;
    let parsedRows = 0;
    let autoRow = 0;

    for (const rowEl of rowElements) {
        const rAttr = Number(getAttr(rowEl, "r"));
        const rIdx = Number.isFinite(rAttr) && rAttr > 0 ? rAttr - 1 : autoRow;
        autoRow = rIdx + 1;
        totalRows = Math.max(totalRows, rIdx + 1);
        if (rIdx >= MAX_PARSED_ROWS) continue;
        parsedRows = Math.max(parsedRows, rIdx + 1);

        let autoCol = 0;
        for (const cEl of childElements(rowEl, "c")) {
            const ref = parseCellRef(getAttr(cEl, "r"));
            const cIdx = ref ? ref.col : autoCol;
            autoCol = cIdx + 1;
            totalCols = Math.max(totalCols, cIdx + 1);
            if (cIdx >= MAX_DISPLAY_COLS) continue;

            const type = getAttr(cEl, "t");
            const styleIdx = Number(getAttr(cEl, "s")) || 0;
            const xf = styles.xfs[styleIdx] || { fmtCode: "General", fill: "", font: { bold: false, color: "" }, horizontal: "" };
            const fEl = firstChild(cEl, "f");
            const vEl = firstChild(cEl, "v");
            const isEl = firstChild(cEl, "is");
            const formula = fEl?.textContent?.trim() || "";
            const hasCachedValue = Boolean(vEl && vEl.textContent !== "");

            let rawValue = null;
            if (type === "s") {
                const strIdx = Number(vEl?.textContent);
                rawValue = Number.isFinite(strIdx) ? sharedStrings[strIdx] ?? "" : "";
            } else if (type === "inlineStr") {
                const directT = firstChild(isEl, "t");
                rawValue = directT
                    ? directT.textContent || ""
                    : childElements(isEl, "r")
                          .map((r) => firstChild(r, "t")?.textContent || "")
                          .join("");
            } else if (type === "str" || type === "e") {
                rawValue = vEl?.textContent ?? "";
            } else if (type === "b") {
                rawValue = vEl?.textContent === "1";
            } else if (hasCachedValue) {
                const num = Number(vEl.textContent);
                rawValue = Number.isFinite(num) ? num : vEl.textContent;
            }

            const cell = {
                row: rIdx,
                col: cIdx,
                rawValue,
                formula,
                hasCachedValue,
                type,
                xf,
            };
            cellMap.set(`${rIdx}:${cIdx}`, cell);
        }
    }

    return {
        name,
        colWidths,
        merges,
        cellMap,
        totalRows,
        totalCols,
        parsedRows,
        date1904,
    };
};

const formatDisplayCell = (cell, resolvedValue, formulaUnresolved) => {
    const isNumeric = typeof resolvedValue === "number" && Number.isFinite(resolvedValue);
    let display = "";
    if (formulaUnresolved) {
        display = `=${cell.formula}`;
    } else if (isBlank(resolvedValue)) {
        display = "";
    } else if (typeof resolvedValue === "boolean") {
        display = resolvedValue ? "TRUE" : "FALSE";
    } else if (isNumeric) {
        display = formatNumericValue(resolvedValue, cell.xf.fmtCode, cell.date1904);
    } else {
        display = String(resolvedValue);
    }

    const fill = cell.xf.fill || "";
    const textColor = cell.xf.font?.color || "";
    const align =
        cell.xf.horizontal === "center"
            ? "center"
            : cell.xf.horizontal === "right"
              ? "right"
              : cell.xf.horizontal === "left"
                ? "left"
                : isNumeric && !isDateFormat(cell.xf.fmtCode)
                  ? "right"
                  : "left";

    return {
        text: display,
        numeric: isNumeric && !formulaUnresolved,
        formula: cell.formula ? `=${cell.formula}` : "",
        unresolvedFormula: formulaUnresolved,
        fill,
        fillIsDark: fill ? luminance(fill) < 0.45 : false,
        textColor,
        bold: Boolean(cell.xf.font?.bold),
        align,
    };
};

const finalizeSheet = (rawSheet, evaluator) => {
    const displayRows = Math.min(rawSheet.parsedRows, MAX_DISPLAY_ROWS);
    const displayCols = Math.min(rawSheet.totalCols, MAX_DISPLAY_COLS);
    let unresolvedFormulas = 0;
    let formulaCount = 0;
    const rows = [];

    for (let r = 0; r < displayRows; r += 1) {
        const rowCells = [];
        for (let c = 0; c < displayCols; c += 1) {
            const cell = rawSheet.cellMap.get(`${r}:${c}`);
            if (!cell) {
                rowCells.push({
                    text: "",
                    numeric: false,
                    formula: "",
                    unresolvedFormula: false,
                    fill: "",
                    fillIsDark: false,
                    textColor: "",
                    bold: false,
                    align: "left",
                });
                continue;
            }
            let resolved = cell.rawValue;
            let unresolved = false;
            if (cell.formula) {
                formulaCount += 1;
                if (!cell.hasCachedValue || isBlank(cell.rawValue)) {
                    try {
                        resolved = evaluator.readCellValue(rawSheet.name, r, c, 0);
                    } catch {
                        unresolved = true;
                        unresolvedFormulas += 1;
                    }
                }
            }
            rowCells.push(formatDisplayCell({ ...cell, date1904: rawSheet.date1904 }, resolved, unresolved));
        }
        rows.push(rowCells);
    }

    // Build merge lookup maps so merged cells render cleanly when unfiltered.
    const mergeSpans = new Map();
    const mergedHidden = new Set();
    for (const m of rawSheet.merges) {
        if (m.r0 >= displayRows || m.c0 >= displayCols) continue;
        const rowSpan = Math.min(displayRows - 1, m.r1) - m.r0 + 1;
        const colSpan = Math.min(displayCols - 1, m.c1) - m.c0 + 1;
        if (rowSpan <= 1 && colSpan <= 1) continue;
        mergeSpans.set(`${m.r0}:${m.c0}`, { rowSpan, colSpan });
        for (let r = m.r0; r <= m.r0 + rowSpan - 1; r += 1) {
            for (let c = m.c0; c <= m.c0 + colSpan - 1; c += 1) {
                if (r !== m.r0 || c !== m.c0) mergedHidden.add(`${r}:${c}`);
            }
        }
    }

    return {
        name: rawSheet.name,
        rows,
        colWidths: rawSheet.colWidths,
        colCount: displayCols,
        totalRows: rawSheet.totalRows,
        totalCols: rawSheet.totalCols,
        truncatedRows: rawSheet.totalRows > displayRows,
        truncatedCols: rawSheet.totalCols > displayCols,
        formulaCount,
        unresolvedFormulas,
        mergeSpans,
        mergedHidden,
    };
};

export async function parseXlsxWorkbook(bytes) {
    const zip = await JSZip.loadAsync(bytes);
    const workbookXml = await readZipText(zip, "xl/workbook.xml");
    if (!workbookXml) throw new Error("MISSING_WORKBOOK");
    const workbookRoot = parseXml(workbookXml);

    const wbPr = firstChild(workbookRoot, "workbookPr");
    const date1904 = getAttr(wbPr, "date1904") === "1" || getAttr(wbPr, "date1904") === "true";

    const relsXml = await readZipText(zip, "xl/_rels/workbook.xml.rels");
    const relTargets = new Map();
    if (relsXml) {
        const relsRoot = parseXml(relsXml);
        for (const rel of childElements(relsRoot, "Relationship")) {
            const id = getAttr(rel, "Id");
            const target = getAttr(rel, "Target");
            const normalized = normalizeZipPath("xl/", target);
            if (id && normalized) relTargets.set(id, normalized);
        }
    }

    const sharedXml = await readZipText(zip, "xl/sharedStrings.xml");
    const sharedStrings = sharedXml ? extractSharedStrings(parseXml(sharedXml)) : [];

    const stylesXml = await readZipText(zip, "xl/styles.xml");
    const styles = stylesXml ? extractStyles(parseXml(stylesXml)) : extractStyles(null);

    const sheetsEl = firstChild(workbookRoot, "sheets");
    const sheetEntries = childElements(sheetsEl, "sheet").slice(0, MAX_SHEETS);
    const rawSheets = [];
    const sheetsByName = new Map();

    for (let i = 0; i < sheetEntries.length; i += 1) {
        const sheetEl = sheetEntries[i];
        const name = getAttr(sheetEl, "name") || `Sheet${i + 1}`;
        const rId = getAttr(sheetEl, "id");
        const path = relTargets.get(rId) || `xl/worksheets/sheet${i + 1}.xml`;
        const xml = await readZipText(zip, path);
        if (!xml) continue;
        const parsed = parseWorksheet(name, xml, sharedStrings, styles, date1904);
        rawSheets.push(parsed);
        sheetsByName.set(name, parsed);
    }

    if (rawSheets.length === 0) throw new Error("EMPTY_WORKBOOK");
    const evaluator = createFormulaEvaluator(sheetsByName);
    return {
        sheets: rawSheets.map((sheet) => finalizeSheet(sheet, evaluator)),
        format: "xlsx",
    };
}

export function parseDelimitedSheet(text, filename = "table.csv") {
    const clean = String(text || "").replace(/^\uFEFF/, "");
    const firstLine = clean.split(/\r?\n/, 1)[0] || "";
    const isTsv = /\.tsv$/i.test(filename) || (firstLine.split("\t").length > firstLine.split(",").length);
    const delimiter = isTsv ? "\t" : ",";

    const parsedRows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;

    for (let i = 0; i < clean.length; i += 1) {
        const ch = clean[i];
        if (inQuotes) {
            if (ch === '"' && clean[i + 1] === '"') {
                cell += '"';
                i += 1;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                cell += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === delimiter) {
            row.push(cell);
            cell = "";
        } else if (ch === "\n" || ch === "\r") {
            if (ch === "\r" && clean[i + 1] === "\n") i += 1;
            row.push(cell);
            parsedRows.push(row);
            row = [];
            cell = "";
            if (parsedRows.length >= MAX_PARSED_ROWS) break;
        } else {
            cell += ch;
        }
    }
    if (cell.length > 0 || row.length > 0) {
        row.push(cell);
        parsedRows.push(row);
    }

    // Drop trailing empty line left by final newline.
    while (parsedRows.length > 0 && parsedRows[parsedRows.length - 1].every((v) => v === "")) {
        parsedRows.pop();
    }

    const totalCols = parsedRows.reduce((max, r) => Math.max(max, r.length), 0);
    const displayCols = Math.min(totalCols, MAX_DISPLAY_COLS);
    const displayRows = Math.min(parsedRows.length, MAX_DISPLAY_ROWS);

    const rows = parsedRows.slice(0, displayRows).map((r, rIdx) =>
        Array.from({ length: displayCols }, (_, cIdx) => {
            const val = r[cIdx] ?? "";
            const trimmed = val.trim();
            const isNumeric = trimmed !== "" && /^-?\d+(?:\.\d+)?$/.test(trimmed);
            return {
                text: val,
                numeric: isNumeric,
                formula: "",
                unresolvedFormula: false,
                fill: "",
                fillIsDark: false,
                textColor: "",
                bold: rIdx === 0,
                align: rIdx === 0 ? "left" : isNumeric ? "right" : "left",
            };
        }),
    );

    const baseName = String(filename || "table").split(/[\\/]/).pop() || "table";
    return {
        sheets: [
            {
                name: baseName.replace(/\.[^.]+$/, "") || baseName,
                rows,
                colWidths: {},
                colCount: displayCols,
                totalRows: parsedRows.length,
                totalCols,
                truncatedRows: parsedRows.length > displayRows,
                truncatedCols: totalCols > displayCols,
                formulaCount: 0,
                unresolvedFormulas: 0,
                mergeSpans: new Map(),
                mergedHidden: new Set(),
            },
        ],
        format: isTsv ? "tsv" : "csv",
    };
}

export async function parseSpreadsheet(bytes, filename = "") {
    if (/\.(csv|tsv)$/i.test(filename)) {
        return parseDelimitedSheet(new TextDecoder().decode(bytes), filename);
    }
    return parseXlsxWorkbook(bytes);
}
