import { readFile } from 'node:fs/promises';
import { docxHasHeadingStyles as dhs, parseDocxStructured as pds, parseDocxFlat as pdf } from '../src/lib/course-import.ts';

const v1 = await readFile('imports/Dispensa_Corso_Extension_Ciglia_TheBeautyCircle.docx');
const v2 = await readFile('imports/Dispensa_Corso_Extension_Ciglia_Vol2_TheBeautyCircle.docx');

const saved1 = new Set(); const e1 = [];
const mods1 = await pds(v1, 'testcourse', saved1, e1);
console.log('V1 modules:', mods1.length, 'images:', saved1.size, 'errors:', e1);
for (const m of mods1) console.log('  MOD:', JSON.stringify(m.title.slice(0, 60)), 'lessons:', m.lessons.length);

const saved2 = new Set(); const e2 = [];
const mods2 = await pdf(v2, 'testcourse', saved2, e2);
console.log('\nV2 modules:', mods2.length, 'images:', saved2.size, 'errors:', e2);
for (const m of mods2) {
  console.log('  MOD:', JSON.stringify(m.title.slice(0, 70)), 'lessons:', m.lessons.length);
  for (const l of m.lessons.slice(0, 12)) console.log('      -', JSON.stringify(l.title.slice(0, 70)), '| content:', l.contentHtml.length, 'chars | img:', /<img/.test(l.contentHtml));
  if (m.lessons.length > 12) console.log('      ... +' + (m.lessons.length - 12) + ' more');
}
