// Package xlsx: penulis file Excel (.xlsx) sederhana tanpa library luar.
// 1 sheet: judul, baris info, baris kosong, header tebal, lalu data.
package xlsx

import (
	"archive/zip"
	"bytes"
	"fmt"
	"strconv"
	"strings"
)

// Sheet = isi file Excel.
type Sheet struct {
	Name   string    // nama sheet (maks 31 karakter)
	Title  string    // baris 1 (tebal besar)
	Info   []string  // baris keterangan di bawah judul (mis. filter)
	Head   []string  // header kolom (tebal + abu)
	Rows   [][]any   // data: string, int, int64, float64, *int64 / nil = kosong
	Widths []float64 // lebar kolom (karakter)
}

// Bytes: hasilkan isi file .xlsx.
func (s Sheet) Bytes() ([]byte, error) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	files := [][2]string{
		{"[Content_Types].xml", contentTypes},
		{"_rels/.rels", rootRels},
		{"xl/workbook.xml", workbook(s.Name)},
		{"xl/_rels/workbook.xml.rels", workbookRels},
		{"xl/worksheets/sheet1.xml", s.sheetXML()},
		{"xl/styles.xml", styles},
	}
	for _, f := range files {
		w, err := zw.Create(f[0])
		if err != nil {
			return nil, err
		}
		if _, err := w.Write([]byte(f[1])); err != nil {
			return nil, err
		}
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// esc: escape XML + buang karakter kontrol yang tidak sah di XML.
func esc(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch {
		case r == '&':
			b.WriteString("&amp;")
		case r == '<':
			b.WriteString("&lt;")
		case r == '>':
			b.WriteString("&gt;")
		case r == '"':
			b.WriteString("&quot;")
		case r < 0x20 && r != '\t' && r != '\n' && r != '\r':
			// dibuang
		default:
			b.WriteRune(r)
		}
	}
	return b.String()
}

// col: 0 -> A, 25 -> Z, 26 -> AA.
func col(i int) string {
	s := ""
	for n := i + 1; n > 0; n = (n - 1) / 26 {
		s = string(rune('A'+(n-1)%26)) + s
	}
	return s
}

// style: 0 biasa, 1 header, 2 judul
func (s Sheet) sheetXML() string {
	type line struct {
		cells []any
		st    int
	}
	lines := []line{{[]any{s.Title}, 2}}
	for _, t := range s.Info {
		lines = append(lines, line{[]any{t}, 0})
	}
	lines = append(lines, line{nil, 0})
	head := make([]any, len(s.Head))
	for i, h := range s.Head {
		head[i] = h
	}
	lines = append(lines, line{head, 1})
	for _, r := range s.Rows {
		lines = append(lines, line{r, 0})
	}

	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`)
	b.WriteString(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`)
	if len(s.Widths) > 0 {
		b.WriteString("<cols>")
		for i, w := range s.Widths {
			fmt.Fprintf(&b, `<col min="%d" max="%d" width="%g" customWidth="1"/>`, i+1, i+1, w)
		}
		b.WriteString("</cols>")
	}
	b.WriteString("<sheetData>")
	for ri, l := range lines {
		r := ri + 1
		fmt.Fprintf(&b, `<row r="%d">`, r)
		for ci, v := range l.cells {
			ref := col(ci) + strconv.Itoa(r)
			num := ""
			str := ""
			switch x := v.(type) {
			case nil:
				continue
			case *int64:
				if x == nil {
					continue
				}
				num = strconv.FormatInt(*x, 10)
			case int:
				num = strconv.Itoa(x)
			case int64:
				num = strconv.FormatInt(x, 10)
			case float64:
				num = strconv.FormatFloat(x, 'f', -1, 64)
			case string:
				if x == "" {
					continue
				}
				str = x
			default:
				str = fmt.Sprint(x)
			}
			if num != "" {
				fmt.Fprintf(&b, `<c r="%s" s="%d"><v>%s</v></c>`, ref, l.st, num)
			} else {
				fmt.Fprintf(&b, `<c r="%s" s="%d" t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>`, ref, l.st, esc(str))
			}
		}
		b.WriteString("</row>")
	}
	b.WriteString("</sheetData></worksheet>")
	return b.String()
}

func workbook(name string) string {
	if r := []rune(name); len(r) > 31 {
		name = string(r[:31])
	}
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
		`<sheets><sheet name="` + esc(name) + `" sheetId="1" r:id="rId1"/></sheets></workbook>`
}

const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
	`<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
	`<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
	`<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
	`<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`

const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
	`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`

const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
	`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
	`<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`

const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
	`<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
	`<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>` +
	`<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
	`<fill><patternFill patternType="solid"><fgColor rgb="FFE7E9EE"/><bgColor indexed="64"/></patternFill></fill></fills>` +
	`<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>` +
	`<border><left style="thin"><color rgb="FFBFC4CE"/></left><right style="thin"><color rgb="FFBFC4CE"/></right><top style="thin"><color rgb="FFBFC4CE"/></top><bottom style="thin"><color rgb="FFBFC4CE"/></bottom><diagonal/></border></borders>` +
	`<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
	`<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
	`<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>` +
	`<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
	`<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
