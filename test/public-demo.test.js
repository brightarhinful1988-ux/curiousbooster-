const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const APP_DIRECTORY = path.join(__dirname, "..");

test("public demo build includes all lessons without account features", (context) => {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "curiousbooster-demo-"));
  context.after(() => fs.rmSync(temporaryDirectory, { recursive: true, force: true }));

  execFileSync(process.execPath, [path.join(APP_DIRECTORY, "scripts", "build-public-demo.js")], {
    cwd: APP_DIRECTORY,
    env: { ...process.env, CURIOUSBOOSTER_DEMO_OUTPUT: temporaryDirectory },
    stdio: "pipe"
  });

  const html = fs.readFileSync(path.join(temporaryDirectory, "index.html"), "utf8");
  const subjectsHtml = fs.readFileSync(path.join(temporaryDirectory, "subjects.html"), "utf8");
  const stylesheet = fs.readFileSync(path.join(temporaryDirectory, "styles.css"), "utf8");
  const robots = fs.readFileSync(path.join(temporaryDirectory, "robots.txt"), "utf8");
  const sitemap = fs.readFileSync(path.join(temporaryDirectory, "sitemap.xml"), "utf8");
  const catalogue = JSON.parse(
    fs.readFileSync(path.join(temporaryDirectory, "curriculum.json"), "utf8")
  );
  const lessons = catalogue.branches.flatMap((branch) => branch.lessons);
  const photoAttributions = {};
  vm.runInNewContext(
    fs.readFileSync(path.join(temporaryDirectory, "assets", "lesson-photo-attributions.js"), "utf8"),
    { window: photoAttributions }
  );
  const lessonReadingImages = {};
  vm.runInNewContext(
    fs.readFileSync(path.join(temporaryDirectory, "assets", "lesson-reading-images.js"), "utf8"),
    { window: lessonReadingImages }
  );
  const readingImages = Object.entries(lessonReadingImages.lessonReadingImages)
    .flatMap(([lessonId, images]) => images.map((image) => ({ lessonId, ...image })));

  assert.match(html, /data-public-demo="true"/);
  assert.match(html, /CURIOUSBOOSTER \| Ghana SHS Science Lessons and Quizzes/);
  assert.match(html, /rel="canonical" href="https:\/\/brightarhinful1988-ux\.github\.io\/curiousbooster-\/"/);
  assert.match(html, /class="welcome-cta" href="subjects\.html"/);
  assert.match(html, /<video class="welcome-video" autoplay muted loop playsinline/);
  assert.match(html, /<source src="img\/ppw10\.mp4" type="video\/mp4"/);
  assert.doesNotMatch(html, /id="branch-picker"|id="lesson-list"/);
  assert.match(subjectsHtml, /id="branch-picker"/);
  assert.match(subjectsHtml, /id="lesson-list"/);
  assert.match(stylesheet, /\.welcome-video\s*\{[\s\S]*object-fit:\s*cover;/);
  assert.ok(fs.existsSync(path.join(temporaryDirectory, "img", "ppw10.mp4")));
  assert.match(robots, /Sitemap: https:\/\/brightarhinful1988-ux\.github\.io\/curiousbooster-\/sitemap\.xml/);
  assert.match(subjectsHtml, /public-demo-notice/);
  assert.match(html, /After installation, the report form will open for you to complete/);
  assert.doesNotMatch(html, /Report your installation/);
  assert.doesNotMatch(html, /install-report/);
  assert.equal(catalogue.branches.length, 8);
  assert.equal(lessons.length, 89);
  assert.equal((sitemap.match(/<url>/g) || []).length, lessons.length + 2);
  assert.match(sitemap, /subjects\.html/);
  assert.match(sitemap, /lesson\.html\?lesson=biology-cells/);
  const algorithmsLesson = lessons.find((lesson) => lesson.id === "computing-algorithms");
  assert.ok(algorithmsLesson);
  assert.equal(algorithmsLesson.duration, "18 min");
  assert.ok(algorithmsLesson.learningNotes.sections.length >= 12);
  const algorithmsReading = [
    ...algorithmsLesson.learningNotes.objectives,
    ...algorithmsLesson.learningNotes.vocabulary.flat(),
    ...algorithmsLesson.learningNotes.sections.map((section) => section.body),
    algorithmsLesson.learningNotes.example,
    algorithmsLesson.learningNotes.recap,
    algorithmsLesson.learningNotes.watchOut,
    algorithmsLesson.code
  ].join(" ");
  assert.ok(algorithmsReading.trim().split(/\s+/).length > 1500);
  assert.match(algorithmsReading, /score >= 50/);
  const algorithmImages = lessonReadingImages.lessonReadingImages["computing-algorithms"];
  assert.equal(algorithmImages.length, 3);
  assert.ok(algorithmImages.every((image) =>
    algorithmsLesson.learningNotes.sections.some((section) => section.title === image.sectionTitle)
  ), "each algorithm photograph should appear next to its matching reading section");
  assert.ok(algorithmImages.every((image) =>
    /\.(?:jpg|jpeg|webp)$/i.test(image.path) &&
    photoAttributions.lessonPhotoAttributions[image.photoAttributionId]?.path === image.path
  ), "algorithm reading images should be real, credited photographs");
  const inlineImageSubjects = catalogue.branches.filter((branch) =>
    branch.lessons.some((lesson) =>
      (lessonReadingImages.lessonReadingImages[lesson.id] || [])
        .some((image) => image.sectionTitle)
    )
  );
  assert.equal(inlineImageSubjects.length, catalogue.branches.length);
  const standardSectionTitles = [
    "Build the central idea",
    "Reason from the evidence",
    "Apply, investigate, and review"
  ];
  for (const [lessonId, images] of Object.entries(lessonReadingImages.lessonReadingImages)) {
    const lesson = lessons.find((entry) => entry.id === lessonId);
    assert.ok(lesson, `reading images should reference an existing lesson: ${lessonId}`);
    const sectionTitles = lesson.learningNotes
      ? lesson.learningNotes.sections.map((section) => section.title)
      : standardSectionTitles;
    assert.ok(images.every((image) =>
      sectionTitles.includes(image.sectionTitle)
    ), `reading images for ${lessonId} should name an existing lesson section`);
    const coverPhoto = photoAttributions.lessonPhotoAttributions[lessonId] ||
      (lessonId === "chemistry-periodic-table"
        ? photoAttributions.lessonPhotoAttributions["chemistry-atomic-structure"]
        : null);
    const imagePaths = [
      coverPhoto?.path,
      ...(lesson.learningNotes?.sections || [])
        .map((section) => section.figure?.src)
        .filter(Boolean),
      ...images.map((image) => image.path)
    ].filter(Boolean);
    assert.equal(
      new Set(imagePaths).size,
      imagePaths.length,
      `images should not repeat within the ${lessonId} reading`
    );
  }
  assert.ok(lessons.every((lesson) =>
    typeof lesson.intro === "string" &&
    lesson.intro.length > 40 &&
    typeof lesson.fact === "string" &&
    lesson.fact.length > 10 &&
    typeof lesson.explanation === "string" &&
    lesson.explanation.length > 10
  ));
  assert.ok(lessons.some((lesson) => lesson.learningNotes));
  assert.ok(lessons.every((lesson) => {
    const photo = photoAttributions.lessonPhotoAttributions[lesson.id] ||
      (lesson.id === "chemistry-periodic-table"
        ? photoAttributions.lessonPhotoAttributions["chemistry-atomic-structure"]
        : null);
    return typeof photo?.path === "string" &&
      fs.existsSync(path.join(temporaryDirectory, photo.path));
  }), "each lesson should have an image available in the public build");
  assert.ok(readingImages.length > 3, "lesson readings should include more than three supplied images");
  assert.ok(readingImages.every((image) => {
    const photo = image.photoAttributionId
      ? photoAttributions.lessonPhotoAttributions[image.photoAttributionId]
      : null;
    return lessons.some((lesson) => lesson.id === image.lessonId) &&
      typeof image.alt === "string" &&
      image.alt.length > 10 &&
      typeof image.caption === "string" &&
      image.caption.length > 20 &&
      fs.existsSync(path.join(temporaryDirectory, image.path)) &&
      (!image.photoAttributionId || photo?.path === image.path);
  }), "each supplied reading image should exist and have accessible, topic-matched text");
  assert.ok(readingImages.every((image) => !image.path.endsWith(".svg")),
    "reading images should not use arrow-based SVG step diagrams");
  assert.ok(fs.existsSync(path.join(temporaryDirectory, "lesson.html")));
  assert.ok(fs.existsSync(path.join(temporaryDirectory, "quiz.html")));
  assert.ok(fs.existsSync(path.join(temporaryDirectory, "service-worker.js")));
  assert.ok(fs.existsSync(path.join(temporaryDirectory, "assets", "ambitious-science-icon.svg")));
  const manifest = JSON.parse(
    fs.readFileSync(path.join(temporaryDirectory, "manifest.webmanifest"), "utf8")
  );
  assert.equal(manifest.id, "./");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.ok(manifest.icons.every((icon) => !icon.src.startsWith("/")));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192"));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512"));
  for (const size of [180, 192, 512]) {
    assert.ok(fs.existsSync(path.join(temporaryDirectory, "assets", `ambitious-science-icon-${size}.png`)));
  }
  const serviceWorker = fs.readFileSync(path.join(temporaryDirectory, "service-worker.js"), "utf8");
  assert.match(serviceWorker, /SERVER_ONLY_FILES = \[\]/);
  assert.match(serviceWorker, /DEMO_ONLY_FILES = \["curriculum\.json"\]/);

  const quizSource = fs.readFileSync(path.join(temporaryDirectory, "quiz-page.js"), "utf8");
  const lessonSource = fs.readFileSync(path.join(temporaryDirectory, "lesson-page.js"), "utf8");
  const appSource = fs.readFileSync(path.join(temporaryDirectory, "app-client.js"), "utf8");
  const lessonHtml = fs.readFileSync(path.join(temporaryDirectory, "lesson.html"), "utf8");
  assert.match(lessonSource, /appendLessonReadingFigures\(readingSection, lesson\.id, section\.title\)/);
  assert.match(lessonSource, /appendLessonReadingFigures\(\s*extendedSection,\s*lesson\.id,\s*teachingSections\[pageIndex\]\.title\s*\)/);
  const questionBank = quizSource.match(/const challengeQuestions = (\[[\s\S]*?\n\]);/);
  assert.ok(questionBank, "the 30-level question bank should be present");
  const questions = vm.runInNewContext(`(${questionBank[1]})`);
  assert.equal(questions.length, 30);
  assert.ok(questions.every((question) =>
    typeof question.subject === "string" &&
    typeof question.question === "string" &&
    question.options.length === 4 &&
    Number.isInteger(question.answer) &&
    question.answer >= 0 &&
    question.answer < question.options.length &&
    typeof question.explanation === "string"
  ));
  assert.match(quizSource, /level <= 10 \? "Foundation" : level <= 20 \? "Application" : "Challenge"/);
  assert.match(appSource, /lesson\.html\?lesson=\$\{encodeURIComponent\(lesson\.id\)\}/);
  assert.match(lessonSource, /new URLSearchParams\(window\.location\.search\)\.get\("lesson"\)/);
  assert.match(lessonSource, /LESSON READING DOCUMENT/);
  assert.match(lessonSource, /document\.title = `\$\{lesson\.title\} \| CURIOUSBOOSTER`/);
  assert.match(lessonSource, /createLessonReadingImagesSection/);
  assert.match(lessonHtml, /lesson-reading-images\.js/);
  assert.match(lessonSource, /KEY FACT/);
  assert.match(lessonSource, /nextPage\.href = "#quiz-card"/);
  assert.doesNotMatch(lessonSource, /append\(createTopicFigure/);
  assert.match(appSource, /lesson-thumbnail/);
  assert.match(subjectsHtml, /lesson-photo-attributions\.js/);
  assert.doesNotMatch(lessonSource, /createPlaneMirrorFigure/);
  assert.match(quizSource, /new URLSearchParams\(window\.location\.search\)\.get\("lesson"\)/);
  assert.match(lessonHtml, /id="quiz-card"/);
  assert.match(lessonHtml, /<script src="quiz-page\.js" defer><\/script>/);
  assert.match(serviceWorker, /curiousbooster-shell-v16/);
  assert.match(serviceWorker, /subjects\.html/);
  assert.doesNotMatch(quizSource, /[←→]/);
});
