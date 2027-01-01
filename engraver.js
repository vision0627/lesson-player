// Draws MusicXML with Verovio. Runs in a worker; the page falls back to loading it directly.
function engrave(tk, xml, width) {
  tk.setOptions({ adjustPageHeight: true, pageHeight: 60000, pageWidth: width, header: 'none', footer: 'none', breaks: 'auto', xmlIdSeed: 7, scale: 40,
    svgViewBox: true, svgRemoveXlink: true, pageMarginLeft: 70, pageMarginRight: 20, pageMarginTop: 30, pageMarginBottom: 30,
    spacingSystem: 5, spacingStaff: 9, font: 'Leland', staffLineWidth: .13, mnumInterval: 0 });
  if (!tk.loadData(xml) || !tk.getPageCount()) throw Error('engrave');
  const svg = tk.renderToSVG(1), t = tk.renderToTimemap({ includeMeasures: true, includeRests: true });
  return { svg, tm: typeof t == 'string' ? JSON.parse(t) : t, midi: tk.renderToMIDI() };
}
function toolkit(v) { return new Promise(r => { const go = () => { try { const t = new v.toolkit(); t.getVersion(); r(t) } catch { setTimeout(go, 30) } }; go() }) }
if (typeof document == 'undefined') {
  const ready = toolkit(verovio); ready.then(() => postMessage({ ready: 1 }));
  onmessage = async ({ data: m }) => { const tk = await ready; try { postMessage({ id: m.id, r: engrave(tk, m.xml, m.width) }) } catch (x) { postMessage({ id: m.id, err: String(x) }) } };
}
