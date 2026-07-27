// Minda_backend/src/cng/controllers/history.controller.js
import PDFDocument from 'pdfkit-table'
import { AsyncHandler } from '../../utils/asyncHandler.js'
import { historyRows, historyColumns, historyWorkbook } from '../services/history.service.js'

// Traceability exports. `kind` is 'pipe' or 'machine'; `format` is json (the
// on-screen preview), xlsx, or pdf.

const parseOpts = (req) => ({
  from: req.query.from || '',
  to: req.query.to || '',
  line: req.query.line || '',
  status: req.query.status || '',
  machineId: req.query.machineId || '',
  currentUser: req.currentUser,
})

const kindOf = (req) => (String(req.query.kind || req.params.kind || 'pipe') === 'machine' ? 'machine' : 'pipe')

const stamp = () => new Date().toISOString().slice(0, 10)

export const getHistoryReport = AsyncHandler(async (req, res) => {
  const kind = kindOf(req)
  const opts = parseOpts(req)
  const format = String(req.query.format || 'json').toLowerCase()

  if (format === 'xlsx') {
    const { buffer } = await historyWorkbook(kind, opts)
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="cng-${kind}-history-${stamp()}.xlsx"`)
    res.send(Buffer.from(buffer))
    return
  }

  if (format === 'pdf') {
    const rows = await historyRows(kind, opts)
    const cols = historyColumns(kind)
    // Landscape: these are 12–15 column tables, and portrait would either clip
    // them or shrink the text past reading size on a printout.
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 24 })
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="cng-${kind}-history-${stamp()}.pdf"`)
    doc.pipe(res)

    doc.fontSize(14).text(kind === 'machine' ? 'CNG — Machine history' : 'CNG — Pipe history', { align: 'left' })
    doc.fontSize(8).fillColor('#555')
    const range = [opts.from && `from ${opts.from}`, opts.to && `to ${opts.to}`, opts.line && `line ${opts.line}`]
      .filter(Boolean)
      .join(' · ')
    doc.text(`${rows.length} record(s)${range ? ` · ${range}` : ''} · generated ${new Date().toLocaleString()}`)
    doc.moveDown(0.6).fillColor('#000')

    // A PDF is for reading and signing, not analysis — the spreadsheet is the
    // analysis artefact. Cap the rows so a full export cannot produce a
    // thousand-page document nobody opens, and say plainly that it was capped.
    const CAP = 1500
    const shown = rows.slice(0, CAP)
    await doc.table(
      {
        headers: cols.map((c) => ({ label: c.header, property: c.key, width: Math.max(38, c.width * 4.6) })),
        datas: shown.map((r) =>
          Object.fromEntries(cols.map((c) => [c.key, r[c.key] == null ? '' : String(r[c.key])])),
        ),
      },
      { prepareHeader: () => doc.fontSize(7).fillColor('#111'), prepareRow: () => doc.fontSize(7).fillColor('#333') },
    )
    if (rows.length > CAP) {
      doc.moveDown(0.5).fontSize(8).fillColor('#b45309')
      doc.text(`Showing the first ${CAP} of ${rows.length} records — download the Excel file for the full set.`)
    }
    doc.end()
    return
  }

  const rows = await historyRows(kind, opts)
  res.status(200).json({ message: 'ok', kind, count: rows.length, columns: historyColumns(kind), data: rows })
})