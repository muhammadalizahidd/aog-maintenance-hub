/** A small one-page PDF, marked as an example. */
export function samplePdf(title: string, lines: string[] = []) {
  const esc = (s: string) => s.replace(/[^\x20-\x7e]/g, '-').replace(/[\\()]/g, '\\$&');
  const body = [`BT /F1 18 Tf 60 770 Td (${esc(title)}) Tj ET`, ...['Example file. Not a maintenance record.', ...lines].map((l, i) => `BT /F1 11 Tf 60 ${735 - i * 20} Td (${esc(l)}) Tj ET`)].join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${body.length} >>\nstream\n${body}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const at: number[] = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  return `${out}xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}
