import React from "react";
import JSZip from "jszip";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentConversationService } from "../services/agentConversationService";
import { AgentImagePreviewProvider } from "./AgentImagePreview";
import AgentDocumentPreviewPanel from "./AgentDocumentPreviewPanel";
import AgentArtifactPreviewPanel from "./AgentArtifactPreviewPanel";
import SpreadsheetPreview from "./SpreadsheetPreview";
import { parseDelimitedSheet, parseXlsxWorkbook } from "./spreadsheetParser";

vi.mock("../services/agentConversationService", () => ({
    agentConversationService: {
        readAttachment: vi.fn(),
        previewAttachment: vi.fn(),
    },
}));

async function buildSampleXlsxBytes() {
    const zip = new JSZip();
    zip.file(
        "xl/workbook.xml",
        `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="巡检汇总" sheetId="1" r:id="rId1"/>
    <sheet name="巡检明细" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`,
    );
    zip.file(
        "xl/_rels/workbook.xml.rels",
        `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/>
</Relationships>`,
    );
    zip.file(
        "xl/sharedStrings.xml",
        `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="8" uniqueCount="8">
  <si><t>指标</t></si>
  <si><t>数值</t></si>
  <si><t>袁家岗行数</t></si>
  <si><t>占比</t></si>
  <si><t>院区</t></si>
  <si><t>日期</t></si>
  <si><t>状态</t></si>
  <si><r><t>附一院(</t></r><r><t>袁家岗)</t></r><rPh><t>ignored</t></rPh></si>
</sst>`,
    );
    zip.file(
        "xl/styles.xml",
        `<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="yyyy-mm-dd"/>
  </numFmts>
  <fonts count="2">
    <font><sz val="11"/></font>
    <font><b/><color rgb="FFFFFFFF"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF17365D"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFC7CE"/></patternFill></fill>
  </fills>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" applyAlignment="1"><alignment horizontal="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0"/>
    <xf numFmtId="10" fontId="0" fillId="0"/>
    <xf numFmtId="0" fontId="0" fillId="3"/>
  </cellXfs>
</styleSheet>`,
    );
    // Summary sheet with live openpyxl-style formulas WITHOUT cached <v> values.
    zip.file(
        "xl/worksheets/sheet1.xml",
        `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols><col min="1" max="2" width="18"/></cols>
  <sheetData>
    <row r="1">
      <c r="A1" t="s" s="1"><v>0</v></c>
      <c r="B1" t="s" s="1"><v>1</v></c>
    </row>
    <row r="2">
      <c r="A2" t="s"><v>2</v></c>
      <c r="B2"><f>COUNTIF('巡检明细'!A2:A4,"附一院(袁家岗)")</f></c>
    </row>
    <row r="3">
      <c r="A3" t="s"><v>3</v></c>
      <c r="B3" s="3"><f>B2/COUNTA('巡检明细'!A2:A4)</f></c>
    </row>
    <row r="4">
      <c r="A4" t="inlineStr"><is><t>复杂公式</t></is></c>
      <c r="B4"><f>XLOOKUP("a",A1:A2,B1:B2)</f></c>
    </row>
  </sheetData>
</worksheet>`,
    );
    // Detail sheet with merged header/note, date serial 46379 (2026-12-23), rich string, and alert fill.
    zip.file(
        "xl/worksheets/sheet2.xml",
        `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s" s="1"><v>4</v></c>
      <c r="B1" t="s" s="1"><v>5</v></c>
      <c r="C1" t="s" s="1"><v>6</v></c>
    </row>
    <row r="2">
      <c r="A2" t="s"><v>7</v></c>
      <c r="B2" s="2"><v>46379</v></c>
      <c r="C2" t="inlineStr"><is><t>正常</t></is></c>
    </row>
    <row r="3">
      <c r="A3" t="s"><v>7</v></c>
      <c r="B3" s="2"><v>46379</v></c>
      <c r="C3" t="inlineStr" s="4"><is><t>异常</t></is></c>
    </row>
    <row r="4">
      <c r="A4" t="inlineStr"><is><t>附一院(经纬)</t></is></c>
      <c r="B4" s="2"><v>46380</v></c>
      <c r="C4" t="inlineStr"><is><t>正常</t></is></c>
    </row>
    <row r="5">
      <c r="A5" t="inlineStr"><is><t>合并备注行</t></is></c>
    </row>
  </sheetData>
  <mergeCells count="1"><mergeCell ref="A5:C5"/></mergeCells>
</worksheet>`,
    );
    return zip.generateAsync({ type: "arraybuffer" });
}

describe("SpreadsheetPreview and XLSX/CSV right-panel integration", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubGlobal("URL", class extends URL {
            static createObjectURL = vi.fn(() => "blob:sheet-preview");
            static revokeObjectURL = vi.fn();
        });
    });
    afterEach(() => vi.unstubAllGlobals());

    it("parses multi-sheet xlsx, evaluates openpyxl formulas without cached values, ignores rPh, and preserves dates/percentages/merges", async () => {
        const bytes = await buildSampleXlsxBytes();
        const workbook = await parseXlsxWorkbook(bytes);
        expect(workbook.sheets.map((s) => s.name)).toEqual(["巡检汇总", "巡检明细"]);

        const summary = workbook.sheets[0];
        expect(summary.rows[0][0].text).toBe("指标");
        expect(summary.rows[0][0].fill).toBe("#17365D");
        expect(summary.rows[1][1].text).toBe("2");
        expect(summary.rows[1][1].formula).toBe('=COUNTIF(\'巡检明细\'!A2:A4,"附一院(袁家岗)")');
        expect(summary.rows[2][1].text).toBe("66.67%");
        expect(summary.rows[3][1].unresolvedFormula).toBe(true);
        expect(summary.unresolvedFormulas).toBe(1);

        const detail = workbook.sheets[1];
        expect(detail.rows[1][0].text).toBe("附一院(袁家岗)");
        expect(detail.rows[1][1].text).toBe("2026-12-23");
        expect(detail.rows[2][2].fill).toBe("#FFC7CE");
        expect(detail.mergeSpans.get("4:0")).toEqual({ rowSpan: 1, colSpan: 3 });
        expect(detail.mergedHidden.has("4:1")).toBe(true);
    });

    it("switches worksheet tabs and filters rows inside SpreadsheetPreview", async () => {
        const workbook = await parseXlsxWorkbook(await buildSampleXlsxBytes());
        render(<SpreadsheetPreview data={workbook} />);

        expect(screen.getByText("66.67%")).toBeInTheDocument();
        expect(screen.getByText("1 formula(s) require Excel/WPS to evaluate")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("tab", { name: "巡检明细" }));
        expect(screen.getByText("异常")).toBeInTheDocument();
        expect(screen.getByText("合并备注行")).toHaveAttribute("colspan", "3");

        const search = screen.getByRole("textbox", {
            name: "Search this sheet…",
        });
        fireEvent.change(search, { target: { value: "异常" } });
        expect(screen.getByText("异常")).toBeInTheDocument();
        expect(screen.queryByText("附一院(经纬)")).not.toBeInTheDocument();
    });

    it("parses RFC-4180 CSV quotes and TSV delimiters safely", () => {
        const csv = parseDelimitedSheet('\uFEFFname,note\r\n"Alpha, Inc.","said ""ok"""\r\nBeta,42\r\n', "data.csv");
        expect(csv.format).toBe("csv");
        expect(csv.sheets[0].rows[1][0].text).toBe("Alpha, Inc.");
        expect(csv.sheets[0].rows[1][1].text).toBe('said "ok"');
        expect(csv.sheets[0].rows[2][1].numeric).toBe(true);

        const tsv = parseDelimitedSheet("序号\t院区\n1\t袁家岗\n", "rows.tsv");
        expect(tsv.format).toBe("tsv");
        expect(tsv.sheets[0].rows[1][1].text).toBe("袁家岗");
    });

    it("previews attachment-backed xlsx in both AgentArtifactPreviewPanel and AgentDocumentPreviewPanel", async () => {
        const bytes = await buildSampleXlsxBytes();
        agentConversationService.readAttachment.mockResolvedValue(bytes);

        const { unmount } = render(
            <AgentImagePreviewProvider>
                <AgentArtifactPreviewPanel
                    artifact={{
                        id: "sandbox-363",
                        kind: "document",
                        name: "巡检记录表.xlsx",
                        entry: "巡检记录表.xlsx",
                        files: [
                            {
                                path: "巡检记录表.xlsx",
                                attachmentId: 421,
                                contentType:
                                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                            },
                        ],
                    }}
                />
            </AgentImagePreviewProvider>,
        );

        expect(await screen.findByText("66.67%")).toBeInTheDocument();
        expect(screen.queryByText("attachmentPreview.unsupported")).not.toBeInTheDocument();
        unmount();

        render(
            <AgentImagePreviewProvider>
                <AgentDocumentPreviewPanel
                    file={{
                        id: 421,
                        name: "巡检记录表.xlsx",
                        contentType:
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    }}
                />
            </AgentImagePreviewProvider>,
        );

        const panel = screen.getByRole("complementary");
        expect(await within(panel).findByText("66.67%")).toBeInTheDocument();
        expect(within(panel).queryByText("attachmentPreview.unsupported")).not.toBeInTheDocument();
    });
});
