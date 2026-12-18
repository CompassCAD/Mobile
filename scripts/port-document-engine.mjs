// Keep the native renderer and input adapters when porting Desktop document features.
export function portDocumentEngine(engine, desktop) {
  const slice = (start, end) => {
    const a = desktop.indexOf(start), b = desktop.indexOf(end, a + start.length)
    if (a < 0 || b < 0) throw new Error('Desktop document API changed: ' + start)
    return desktop.slice(a, b)
  }
  const paper = slice('  private paperFitZoom()', '  setDocumentProperties(')
    .replaceAll('clientWidth', 'width').replaceAll('clientHeight', 'height')
  const frame = slice('  fitDocumentPaper()', '  applyPreferences()')
    .replace('ctx.strokeRect(x + margin * this.zoom', 'drawPaperMargin(ctx, x + margin * this.zoom')
    .replace(/ *ctx\.setLineDash\([^\n]+\n/g, '')
    .replace("getLocaleKey('documentProperties.custom')", "'Custom size'")
    .replace('getLocaleKey(`documentProperties.${cell.field}`)', 'titleBlockLabels[cell.field]')
    .replace(/    drawFrameWordmark\(ctx, .*\)/, "    if (this.displayRef) drawFrameWordmark(this.displayRef, () => this.markDirty('title block'), sx(brand.x), sy(brand.y), brand.width * this.zoom, brand.height * this.zoom)")
    .replace('    ctx.rect(x, y, width, height)\n    ctx.clip()\n', '')
  return engine.replace(slice('  private paperFitZoom()', '  setDocumentProperties('), () => paper)
    .replace(/  setDocumentProperties\([\s\S]*?\n  \}/, `  setDocumentProperties(properties: DocumentProperties): void {
    this.documentProperties = validateDocumentProperties(properties)
    this.zoom = this.clampZoom(this.zoom)
    this.targetZoom = this.clampZoom(this.targetZoom)
    this.measurementPrecision = properties.measurementPrecision
    this.unitMeasure = properties.measurementUnit
    this.unitConversionFactor = measurementUnits[properties.measurementUnit].factor
    this.markDirty('document properties changed')
  }`)
    .replace(/  fitDocumentPaper\([\s\S]*?(?=  applyPreferences\()/, () => frame)
    .replace(/  applyPreferences\([\s\S]*?\n  \}/, '')
    .replace(/^import .*FrameWordmark.*\n/m, '')
    .replaceAll('../utils/DocumentProperties', './DocumentProperties')
    .replaceAll('../utils/DocumentFrame', './DocumentFrame')
    .replace('import { documentTitleBlockLayout }', 'import { drawPaperMargin, documentTitleBlockLayout, titleBlockLabels }')
    .replace('export class GraphicsRenderer {',
      "import { drawFrameWordmark } from '../platform/FrameWordmark'\nimport { openDocument, saveDocument } from './DrawingDocument'\n\nexport class GraphicsRenderer {\n  openDocument = openDocument\n  saveDocument = saveDocument")
}
