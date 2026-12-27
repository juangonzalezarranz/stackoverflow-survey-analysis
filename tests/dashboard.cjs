// Run from the repository root with the static server on port 8000.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

async function smoke() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", msg => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.route("https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js", route =>
      route.fulfill({ path: path.resolve(require.resolve("d3"), "../../dist/d3.min.js") })
    );
    await page.goto(process.env.DASHBOARD_URL || "http://127.0.0.1:8000/");
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    assert.deepEqual(await page.locator("#tech-family-select option").allTextContents(),
      ["Languages", "Databases", "Frameworks"]);
    const data = await page.evaluate(() => window.SURVEY_VIZ_DATA);
    assert.deepEqual(data.meta.years, [2020, 2021, 2022, 2023, 2024, 2025]);
    assert.deepEqual(data.insights, {
      pythonRisePctPoints: 14.1, postgresVsMySql2025: 15.5,
      remoteShare2025: 32.4, aiUsageShare2025: 78.5,
    });

    async function navigate(scene, button = "#nextScene") {
      await page.click(button);
      await page.waitForSelector(`#scene-${scene}.is-visible`);
    }

    async function readChart(mark, firstYear) {
      const marks = page.locator(`.is-visible svg ${mark}`);
      await marks.first().waitFor();
      const labels = await marks.locator("title").allTextContents();
      assert.ok(labels.length && labels.every(label => !/NaN|undefined/.test(label)));
      const years = [...new Set(labels.map(label => Number(label.match(/202\d/)[0])))];
      assert.deepEqual(years.sort(), data.meta.years.filter(year => year >= firstYear));
    }

    async function change(control, value, mark, year) {
      const chart = page.locator(".is-visible svg");
      const before = await chart.innerHTML();
      await page.selectOption(`#${control}-select`, value);
      assert.notEqual(await chart.innerHTML(), before, control);
      await readChart(mark, year);
    }

    await readChart("circle", 2020);
    await change("tech-family", { index: 1 }, "circle", 2020);
    await change("tech-highlight", "PostgreSQL", "circle", 2020);
    await change("tech-family", "Frameworks", "circle", 2020);
    await page.focus("#tech-highlight-select");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(350);
    assert.ok(await page.isVisible("#scene-1.is-visible"));
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight");
    await page.waitForSelector("#scene-2.is-visible h2:focus");
    await readChart(".layer rect", 2022);
    assert.match(await page.locator("#work-ai-chart title").first().textContent(), /n = [\d,]+/);
    await change("work-ai-metric", "aiUsage", ".layer rect", 2023);
    await change("work-ai-metric", "aiSentiment", ".layer rect", 2023);
    await navigate(3);
    await readChart("circle", 2020);
    await change("career-metric", "experience", "circle", 2020);
    await change("career-metric", "aiExperience", "circle", 2023);
    await navigate(4);
    await readChart("circle", 2020);
    await change("salary-country", "United States", "circle", 2020);
    await change("salary-scale", "log", "circle", 2020);
    assert.match(await page.locator("#salary-chart title").first().textContent(), /Median: \$[\d,]+/);
    await navigate(5);
    assert.ok(await page.isDisabled("#nextScene"));
    await navigate(4, "#prevScene");
    await navigate(1, "#pageButtons button:first-child");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

smoke().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
