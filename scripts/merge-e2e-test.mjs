// End-to-end test of module-merge and lesson-merge on a SCRATCH course.
// Uses the live admin API (x-api-key). Prints verified numbers.
const BASE = "https://site-phi-six-14.vercel.app";
const KEY = "elevate-admin-2026";
const H = { "x-api-key": KEY, "content-type": "application/json" };
const j = (r) => r.json().catch(() => ({}));

const api = async (path, opts = {}) => {
  const r = await fetch(BASE + path, { ...opts, headers: { ...H, ...(opts.headers || {}) } });
  const body = await j(r);
  return { status: r.status, body };
};

const log = (s) => console.log(s);
let failures = 0;
const check = (cond, label) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`);
  if (!cond) failures++;
};

// ---- 1. Create scratch course ----
const stamp = Date.now();
const c = await api("/api/admin/courses", {
  method: "POST",
  body: JSON.stringify({ title: `SCRATCH MERGE TEST ${stamp}`, is_active: false, price_cents: 0 }),
});
check(c.status === 201 || (c.status === 200 && c.body.course), `create scratch course (${c.status})`);
const courseId = c.body.course?.id;
if (!courseId) { console.log("NO COURSE ID, aborting"); process.exit(1); }
log(`course id: ${courseId}`);

// ---- 2. Create modules Capitolo 1/2/3 ----
const mkMod = (title, desc) => api("/api/admin/courses/" + courseId + "/modules", {
  method: "POST", body: JSON.stringify({ title, description: desc }),
});
const m1 = await mkMod("Capitolo 1", "Desc modulo UNO");
const m2 = await mkMod("Capitolo 2", "Desc modulo DUE");
const m3 = await mkMod("Capitolo 3", "Desc modulo TRE");
check(m1.body.module?.id && m2.body.module?.id && m3.body.module?.id, "create 3 modules");
const [mod1, mod2, mod3] = [m1.body.module.id, m2.body.module.id, m3.body.module.id];
log(`modules: ${mod1}, ${mod2}, ${mod3}`);

// ---- 3. Lessons: module1 x2, module2 x2 ----
const mkLesson = (moduleId, title, extra = {}) => api("/api/admin/modules/" + moduleId + "/lessons", {
  method: "POST", body: JSON.stringify({ title, ...extra }),
});
const l1a = await mkLesson(mod1, "Lezione 1A", { content_text: "<p>cont 1A</p>", content_text_it: "<p>cont 1A it</p>", content_text_en: "<p>cont 1A en</p>", duration_minutes: 5, video_url: "v1a.mp4" });
const l1b = await mkLesson(mod1, "Lezione 1B", { content_text: "<p>cont 1B</p>", duration_minutes: 3 });
const l2a = await mkLesson(mod2, "Lezione 2A", { content_text: "<p>cont 2A</p>", content_text_it: "<p>cont 2A it</p>", duration_minutes: 7, pdf_url: "p2a.pdf" });
const l2b = await mkLesson(mod2, "Lezione 2B", { content_text: "<p>cont 2B</p>", content_text_en: "<p>cont 2B en</p>", duration_minutes: 2, video_url: "v2b.mp4" });
check(l1a.body.lesson?.id && l1b.body.lesson?.id && l2a.body.lesson?.id && l2b.body.lesson?.id, "create 4 lessons (2 per module 1-2)");

// ---- 4. Merge MODULE 2 into MODULE 1 ----
const mm = await api(`/api/admin/modules/${mod2}/merge`, { method: "POST" });
check(mm.status === 200 && mm.body.ok, `merge module 2 into 1 (${mm.status})`);
log(`  response: ${JSON.stringify(mm.body)}`);

// ---- 5. Verify module merge ----
const got = await api(`/api/admin/courses/${courseId}/modules`);
const mods = got.body.modules || [];
check(mods.length === 2, `modules count now 2 (got ${mods.length})`);
check(!mods.some((m) => m.id === mod2), "module 2 deleted");
const a = mods[0], b = mods[1];
check(a.id === mod1, "module 1 first");
check(b.id === mod3, "module 3 second");
check(a.sort_order === 1 && b.sort_order === 2, `sort_order renumbered 1,2 (${a.sort_order},${b.sort_order})`);
check(a.title === "Capitolo 1" && b.title === "Capitolo 2", `chapter titles renumbered (${a.title},${b.title})`);
check(a.lessons.length === 4, `module 1 now has 4 lessons (got ${a.lessons.length})`);
const order = a.lessons.map((l) => l.sort_order).join(",");
check(order === "1,2,3,4", `lesson sort_order in module1 = 1..4 (got ${order})`);
const inA = a.lessons.map((l) => l.title);
check(inA.includes("Lezione 1A") && inA.includes("Lezione 1B") && inA.includes("Lezione 2A") && inA.includes("Lezione 2B"), "all 4 lesson titles present in module 1");
const l2aNow = a.lessons.find((l) => l.title === "Lezione 2A");
const l1aNow = a.lessons.find((l) => l.title === "Lezione 1A");
check((l2aNow.sort_order === 3), `Lezione 2A now at position 3 (got ${l2aNow?.sort_order})`);
check(a.description.includes("Desc modulo UNO") && a.description.includes("Desc modulo DUE") && a.description.includes("<br><br>"), `module 1 description concatenated (${a.description})`);
check(a.description_it.includes("Desc modulo UNO") === false || a.description_it === "Desc modulo UNO" || a.description_it.includes("Desc modulo DUE") === false, "description_it append (mod2 had no _it desc)");
check(b.lessons.length === 0, `module 3 (now 2nd) has 0 lessons (got ${b.lessons.length})`);

// ---- 6. First module merge -> 400 ----
const first = await api(`/api/admin/modules/${mod1}/merge`, { method: "POST" });
check(first.status === 400, `merge first module returns 400 (got ${first.status})`);
log(`  400 msg: ${JSON.stringify(first.body)}`);

// ---- 7. Lesson merge test: new module with 3 lessons ----
const m4 = await mkMod("Capitolo Solo", "mod per lesson merge");
const mod4 = m4.body.module.id;
const la = await mkLesson(mod4, "Lez A", { content_text: "<p>A base</p>", content_text_it: "<p>A it</p>", content_text_en: "<p>A en</p>", duration_minutes: 4 });
const lb = await mkLesson(mod4, "Lez B", { content_text: "<p>B base</p>", content_text_it: "<p>B it</p>", content_text_en: "<p>B en</p>", duration_minutes: 6, video_url: "videoB.mp4", pdf_url: "pdfB.pdf" });
const lc = await mkLesson(mod4, "Lez C", { content_text: "<p>C base</p>", duration_minutes: 9 });
const idA = la.body.lesson.id, idB = lb.body.lesson.id, idC = lc.body.lesson.id;
check(idA && idB && idC, "create 3 lessons in merge-test module");

// first lesson merge -> 400
const firstL = await api(`/api/admin/modules/${mod4}/lessons/${idA}/merge`, { method: "POST" });
check(firstL.status === 400, `merge first lesson returns 400 (got ${firstL.status})`);
log(`  400 msg: ${JSON.stringify(firstL.body)}`);

// merge B into A
const ml = await api(`/api/admin/modules/${mod4}/lessons/${idB}/merge`, { method: "POST" });
check(ml.status === 200 && ml.body.ok, `merge lesson B into A (${ml.status})`);
log(`  response: ${JSON.stringify(ml.body)}`);

const got4 = await api(`/api/admin/courses/${courseId}/modules`);
const m4now = (got4.body.modules || []).find((m) => m.id === mod4);
const lessons = m4now.lessons;
check(lessons.length === 2, `module now has 2 lessons (got ${lessons.length})`);
check(!lessons.some((l) => l.id === idB), "lesson B deleted");
const aNow = lessons.find((l) => l.id === idA);
const cNow = lessons.find((l) => l.id === idC);
check(aNow.content_text === "<p>A base</p><br><br><p>B base</p>", `content_text concatenated (${aNow.content_text})`);
check(aNow.content_text_it === "<p>A it</p><br><br><p>B it</p>", `content_text_it concatenated (${aNow.content_text_it})`);
check(aNow.content_text_en === "<p>A en</p><br><br><p>B en</p>", `content_text_en concatenated (${aNow.content_text_en})`);
check(aNow.video_url === "videoB.mp4", `video inherited (${aNow.video_url})`);
check(aNow.pdf_url === "pdfB.pdf", `pdf inherited (${aNow.pdf_url})`);
check(aNow.duration_minutes === 10, `durations summed 4+6=10 (got ${aNow.duration_minutes})`);
check(aNow.title === "Lez A", `title of A stays (${aNow.title})`);
const order4 = lessons.map((l) => l.sort_order).join(",");
check(order4 === "1,2", `lesson sort_order renumbered 1,2 (got ${order4})`);
check(aNow.sort_order === 1 && cNow.sort_order === 2, "A keeps position 1, C moved to 2");

// ---- 8. Cleanup: hard-delete scratch course ----
const del = await api(`/api/admin/courses/${courseId}`, { method: "DELETE" });
check(del.status === 200, `soft-delete scratch course (${del.status})`);
log(`cleanup: course soft-deleted (hard-delete via SQL next)`);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
console.log(`COURSE_ID=${courseId}`);
process.exit(failures === 0 ? 0 : 1);
