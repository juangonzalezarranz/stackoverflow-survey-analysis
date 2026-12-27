import { createNavigation } from "./navigation.js";


const data = window.SURVEY_VIZ_DATA;

if (!data) {
  throw new Error("SURVEY_VIZ_DATA is missing.");
}

const fmtPct = d3.format(".1%");
const fmtYear = d3.format("d");
const fmtUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const techFamilySelect = document.getElementById("tech-family-select");
const techHighlightSelect = document.getElementById("tech-highlight-select");
const techSummary = document.getElementById("tech-summary");
const workAiMetricSelect = document.getElementById("work-ai-metric-select");
const workAiSummary = document.getElementById("work-ai-summary");
const careerMetricSelect = document.getElementById("career-metric-select");
const careerSummary = document.getElementById("career-summary");
const salaryCountrySelect = document.getElementById("salary-country-select");
const salaryScaleSelect = document.getElementById("salary-scale-select");
const salarySummary = document.getElementById("salary-summary");
const scenePrevButton = document.getElementById("prevScene");
const sceneNextButton = document.getElementById("nextScene");
const scenePages = document.getElementById("pageButtons");
const scenes = Array.from(document.querySelectorAll("[data-scene]"));

const state = {
  techFamily: data.tech.families[0].name,
  techHighlight: "__none__",
  workAiMetric: "remote",
  careerMetric: "age",
  salaryCountry: "Global",
  salaryScale: "linear",
};

const techColors = d3.scaleOrdinal()
  .range(["#0072B2", "#a66b00", "#00795a", "#bd4c00", "#a74379", "#007e90", "#6F4E37", "#783ac3", "#2E8B57", "#8A2BE2"]);

const workColors = {
  remote: {
    Remote: "#0072B2",
    "Hybrid": "#a66b00",
    "In-person": "#bd4c00",
  },
  aiUsage: {
    "Uses AI": "#00795a",
    "Plans to use AI": "#0072B2",
    "No plans to use AI": "#bd4c00",
  },
  aiSentiment: {
    "Very favorable": "#005846",
    Favorable: "#388974",
    Indifferent: "#8c8c8c",
    Unfavorable: "#bf653d",
    "Very unfavorable": "#d7301f",
    "Unsure": "#47799b",
  },
};

const careerColors = d3.scaleOrdinal()
  .range(["#1d4ed8", "#14853d", "#db2777", "#c44a08", "#7c3aed", "#0f766e", "#b91c1c"]);

function renderInsightCards() {
  const cards = [
    {
      label: "Change in Python use (2020→2025)",
      value: `${data.insights.pythonRisePctPoints > 0 ? "+" : ""}${data.insights.pythonRisePctPoints} pp`,
    },
    {
      label: "PostgreSQL lead over MySQL (2025)",
      value: `${data.insights.postgresVsMySql2025 > 0 ? "+" : ""}${data.insights.postgresVsMySql2025} pp`,
    },
    {
      label: "Remote work in 2025",
      value: `${data.insights.remoteShare2025}%`,
    },
    {
      label: "AI use (2025)",
      value: `${data.insights.aiUsageShare2025}%`,
    },
  ];

  document.getElementById("insight-cards").innerHTML = cards
    .map(
      (item) => `
        <article class="insight-card">
          <div class="value">${item.value}</div>
          <div class="label">${item.label}</div>
        </article>
      `,
    )
    .join("");
}

function initControls() {
  techFamilySelect.innerHTML = data.tech.families
    .map((family) => `<option value="${family.name}">${family.name}</option>`)
    .join("");
  techFamilySelect.value = state.techFamily;

  salaryCountrySelect.innerHTML = data.salaryExperience.countries
    .map((country) => `<option value="${country}">${country}</option>`)
    .join("");
  salaryCountrySelect.value = state.salaryCountry;

  refreshTechHighlightOptions();

  techFamilySelect.addEventListener("change", (event) => {
    state.techFamily = event.target.value;
    state.techHighlight = "__none__";
    refreshTechHighlightOptions();
    drawTechChart();
  });

  techHighlightSelect.addEventListener("change", (event) => {
    state.techHighlight = event.target.value;
    drawTechChart();
  });

  workAiMetricSelect.addEventListener("change", (event) => {
    state.workAiMetric = event.target.value;
    drawWorkAiChart();
  });

  careerMetricSelect.addEventListener("change", (event) => {
    state.careerMetric = event.target.value;
    drawCareerChart();
  });

  salaryCountrySelect.addEventListener("change", (event) => {
    state.salaryCountry = event.target.value;
    drawSalaryChart();
  });

  salaryScaleSelect.addEventListener("change", (event) => {
    state.salaryScale = event.target.value;
    drawSalaryChart();
  });
}

function refreshTechHighlightOptions() {
  const family = data.tech.families.find((item) => item.name === state.techFamily);
  techHighlightSelect.innerHTML = [
    `<option value="__none__">None</option>`,
    ...family.technologies.map((tech) => `<option value="${tech}">${tech}</option>`),
  ].join("");
  techHighlightSelect.value = state.techHighlight;
}

function baseSvgSetup(svgId, margin) {
  const svg = d3.select(svgId);
  svg.selectAll("*").remove();

  const rect = svg.node().getBoundingClientRect();
  const width = Math.max(370, rect.width);
  const height = rect.height || 380;

  svg.attr("viewBox", `0 0 ${width} ${height}`);

  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  return { svg, g, innerWidth, innerHeight };
}

function drawLegend(g, items, colorFn, x, y, maxWidth) {
  const itemWidth = 134;
  const itemHeight = 18;
  const columns = Math.max(1, Math.floor((maxWidth || itemWidth) / itemWidth));
  const legend = g.append("g").attr("class", "legend").attr("transform", `translate(${x},${y})`);
  const nodes = legend.selectAll("g")
    .data(items)
    .join("g")
    .attr("transform", (_, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      return `translate(${col * itemWidth},${row * itemHeight})`;
    });
  nodes.append("line")
    .attr("x1", 0)
    .attr("x2", 14)
    .attr("y1", 7)
    .attr("y2", 7)
    .attr("stroke-width", 3)
    .attr("stroke", (d) => colorFn(d));
  nodes.append("text")
    .attr("x", 18)
    .attr("y", 10)
    .text((d) => d);
}

function drawTechChart() {
  const margin = { top: 108, right: 30, bottom: 42, left: 64 };
  const { g, innerWidth, innerHeight } = baseSvgSetup("#tech-chart", margin);

  const family = data.tech.families.find((item) => item.name === state.techFamily);
  const technologies = family.technologies;
  const records = data.tech.records.filter((row) => row.family === state.techFamily);
  const years = Array.from(new Set(records.map((row) => row.year))).sort((a, b) => a - b);
  const firstYear = years[0];
  const lastYear = years[years.length - 1];

  const series = technologies.map((technology) => ({
    technology,
    values: years.map((year) => records.find((row) => row.technology === technology && row.year === year)),
  }));

  techColors.domain(technologies);
  const yMax = d3.max(series, (s) => d3.max(s.values, (v) => v.share)) * 1.08;
  const x = d3.scaleLinear().domain(d3.extent(years)).range([0, innerWidth]);
  const y = d3.scaleLinear().domain([0, yMax]).nice().range([innerHeight, 0]);

  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).ticks(years.length).tickFormat(fmtYear));
  g.append("g")
    .call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(".0%")));
  g.append("g")
    .call(d3.axisLeft(y).ticks(6).tickSize(-innerWidth).tickFormat(""))
    .attr("color", "#d5dce5")
    .select(".domain").remove();

  const line = d3.line()
    .x((d) => x(d.year))
    .y((d) => y(d.share));

  const highlighted = state.techHighlight !== "__none__" ? state.techHighlight : null;

  const layer = g.append("g");
  layer.selectAll("path")
    .data(series)
    .join("path")
    .attr("fill", "none")
    .attr("stroke", (d) => techColors(d.technology))
    .attr("stroke-width", (d) => (d.technology === highlighted ? 3.5 : 2))
    .attr("opacity", (d) => (highlighted && d.technology !== highlighted ? 0.22 : 0.9))
    .attr("d", (d) => line(d.values));

  const points = layer.selectAll("g")
    .data(series)
    .join("g")
    .attr("fill", (d) => techColors(d.technology))
    .attr("opacity", (d) => (highlighted && d.technology !== highlighted ? 0.22 : 0.95));

  points.selectAll("circle")
    .data((d) => d.values.map((value) => ({ ...value, technology: d.technology })))
    .join("circle")
    .attr("cx", (d) => x(d.year))
    .attr("cy", (d) => y(d.share))
    .attr("r", 3)
    .append("title")
    .text((d) => `${d.technology}\n${d.year}: ${fmtPct(d.share)} (${d.count.toLocaleString("en-US")} of ${d.base.toLocaleString("en-US")})`);

  drawLegend(g, technologies, (tech) => techColors(tech), 0, -76, innerWidth);

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 34)
    .attr("text-anchor", "middle")
    .attr("fill", "#4b5563")
    .text("Survey year");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerHeight / 2)
    .attr("y", -44)
    .attr("text-anchor", "middle")
    .attr("fill", "#4b5563")
    .text("Share of valid answers");

  const deltas = technologies.map((technology) => {
    const start = records.find((r) => r.technology === technology && r.year === firstYear)?.share ?? 0;
    const end = records.find((r) => r.technology === technology && r.year === lastYear)?.share ?? 0;
    return { technology, delta: (end - start) * 100 };
  }).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const topChange = deltas[0];
  techSummary.textContent = `${state.techFamily}: largest absolute change in ${firstYear}-${lastYear}: ${topChange.technology} (${topChange.delta > 0 ? "+" : ""}${topChange.delta.toFixed(1)} pp).`;
}

function metricConfig() {
  if (state.workAiMetric === "remote") {
    return {
      records: data.remote,
      key: "mode",
      categories: ["Remote", "Hybrid", "In-person"],
      colors: workColors.remote,
      title: "Work arrangements",
    };
  }
  if (state.workAiMetric === "aiUsage") {
    return {
      records: data.aiUsage,
      key: "status",
      categories: ["Uses AI", "Plans to use AI", "No plans to use AI"],
      colors: workColors.aiUsage,
      title: "AI adoption",
    };
  }
  return {
    records: data.aiSentiment,
    key: "sentiment",
    categories: ["Very favorable", "Favorable", "Indifferent", "Unfavorable", "Very unfavorable", "Unsure"],
    colors: workColors.aiSentiment,
    title: "AI sentiment",
  };
}

function drawWorkAiChart() {
  const margin = { top: 108, right: 30, bottom: 42, left: 64 };
  const { g, innerWidth, innerHeight } = baseSvgSetup("#work-ai-chart", margin);
  const cfg = metricConfig();
  const years = Array.from(new Set(cfg.records.map((d) => d.year))).sort((a, b) => a - b);

  const rows = years.map((year) => {
    const row = { year, base: cfg.records.find(d => d.year === year).base };
    for (const category of cfg.categories) {
      const item = cfg.records.find((d) => d.year === year && d[cfg.key] === category);
      row[category] = item ? item.share : 0;
    }
    return row;
  });

  const x = d3.scaleBand().domain(years).range([0, innerWidth]).padding(0.22);
  const y = d3.scaleLinear().domain([0, 1]).range([innerHeight, 0]);
  const stack = d3.stack().keys(cfg.categories);
  const layers = stack(rows);

  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickFormat(fmtYear));
  g.append("g")
    .call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(".0%")));
  g.append("g")
    .call(d3.axisLeft(y).ticks(6).tickSize(-innerWidth).tickFormat(""))
    .attr("color", "#d5dce5")
    .select(".domain").remove();

  g.selectAll("g.layer")
    .data(layers)
    .join("g")
    .attr("class", "layer")
    .attr("fill", (d) => cfg.colors[d.key])
    .selectAll("rect")
    .data((d) => d.map((value) => ({ ...value, key: d.key })))
    .join("rect")
    .attr("x", (d) => x(d.data.year))
    .attr("y", (d) => y(d[1]))
    .attr("height", (d) => y(d[0]) - y(d[1]))
    .attr("width", x.bandwidth())
    .append("title")
    .text((d) => `${d.data.year} · ${d.key}: ${fmtPct(d.data[d.key])} (n = ${d.data.base.toLocaleString("en-US")})`);

  drawLegend(g, cfg.categories, (c) => cfg.colors[c], 0, -76, innerWidth);

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", -88)
    .attr("text-anchor", "middle")
    .attr("fill", "#1f2937")
    .style("font-size", "0.95rem")
    .text(cfg.title);

  const first = years[0];
  const last = years[years.length - 1];

  if (state.workAiMetric === "remote") {
    const start = cfg.records.find((d) => d.year === first && d.mode === "Remote")?.share ?? 0;
    const end = cfg.records.find((d) => d.year === last && d.mode === "Remote")?.share ?? 0;
    workAiSummary.textContent = `Remote work went from ${fmtPct(start)} (${first}) to ${fmtPct(end)} (${last}).`;
  } else if (state.workAiMetric === "aiUsage") {
    const start = cfg.records.find((d) => d.year === first && d.status === "Uses AI")?.share ?? 0;
    const end = cfg.records.find((d) => d.year === last && d.status === "Uses AI")?.share ?? 0;
    workAiSummary.textContent = `Reported AI use rose from ${fmtPct(start)} (${first}) to ${fmtPct(end)} (${last}).`;
  } else {
    const favorableStart = (cfg.records.find((d) => d.year === first && d.sentiment === "Very favorable")?.share ?? 0)
      + (cfg.records.find((d) => d.year === first && d.sentiment === "Favorable")?.share ?? 0);
    const favorableEnd = (cfg.records.find((d) => d.year === last && d.sentiment === "Very favorable")?.share ?? 0)
      + (cfg.records.find((d) => d.year === last && d.sentiment === "Favorable")?.share ?? 0);
    workAiSummary.textContent = `Favorable views of AI went from ${fmtPct(favorableStart)} (${first}) to ${fmtPct(favorableEnd)} (${last}).`;
  }
}

function careerMetricConfig() {
  if (state.careerMetric === "age") {
    return {
      records: data.career.records.filter((row) => row.metric === "Age"),
      key: "band",
      series: data.career.ageBands,
      title: "Age distribution",
      summary: "Age groups",
    };
  }
  if (state.careerMetric === "experience") {
    return {
      records: data.career.records.filter((row) => row.metric === "Professional experience"),
      key: "band",
      series: data.career.experienceBands,
      title: "Experience distribution",
      summary: "Experience groups",
    };
  }
  return {
    records: data.aiExperience.map((row) => ({
      ...row,
      band: row.experienceBand,
    })),
    key: "band",
    series: data.career.experienceBands,
    title: "AI use by experience",
    summary: "AI use",
  };
}

function drawCareerChart() {
  const margin = { top: 108, right: 30, bottom: 42, left: 64 };
  const { g, innerWidth, innerHeight } = baseSvgSetup("#career-chart", margin);
  const cfg = careerMetricConfig();
  const years = Array.from(new Set(cfg.records.map((row) => row.year))).sort((a, b) => a - b);
  const firstYear = years[0];
  const lastYear = years[years.length - 1];
  const isAiExperience = state.careerMetric === "aiExperience";

  const series = cfg.series.map((band) => ({
    band,
    values: years.map((year) => cfg.records.find((row) => row.year === year && row[cfg.key] === band)),
  }));

  careerColors.domain(cfg.series);
  const yMax = d3.max(series, (s) => d3.max(s.values, (v) => (v ? v.share : 0))) * 1.1;
  const x = d3.scaleLinear().domain(d3.extent(years)).range([0, innerWidth]);
  const y = d3.scaleLinear().domain([0, yMax]).nice().range([innerHeight, 0]);

  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).ticks(years.length).tickFormat(fmtYear));
  g.append("g")
    .call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(".0%")));
  g.append("g")
    .call(d3.axisLeft(y).ticks(6).tickSize(-innerWidth).tickFormat(""))
    .attr("color", "#d5dce5")
    .select(".domain").remove();

  const line = d3.line()
    .defined((d) => d && d.base > 0)
    .x((d) => x(d.year))
    .y((d) => y(d.share));

  const layer = g.append("g");
  layer.selectAll("path")
    .data(series)
    .join("path")
    .attr("fill", "none")
    .attr("stroke", (d) => careerColors(d.band))
    .attr("stroke-width", 2.2)
    .attr("opacity", 0.88)
    .attr("d", (d) => line(d.values));

  layer.selectAll("g.points")
    .data(series)
    .join("g")
    .attr("fill", (d) => careerColors(d.band))
    .selectAll("circle")
    .data((d) => d.values.filter(Boolean).map((value) => ({ ...value, band: d.band })))
    .join("circle")
    .attr("cx", (d) => x(d.year))
    .attr("cy", (d) => y(d.share))
    .attr("r", 3)
    .append("title")
    .text((d) => `${d.band}\n${d.year}: ${fmtPct(d.share)} (${d.count.toLocaleString("en-US")} of ${d.base.toLocaleString("en-US")})`);

  drawLegend(g, cfg.series, (band) => careerColors(band), 0, -76, innerWidth);

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", -88)
    .attr("text-anchor", "middle")
    .attr("fill", "#1f2937")
    .style("font-size", "0.95rem")
    .text(cfg.title);

  const lowBand = state.careerMetric === "age" ? "18-24" : "0-2 years";
  const highBand = state.careerMetric === "age" ? "35-44" : "15+ years";
  const lowStart = cfg.records.find((d) => d.year === firstYear && d[cfg.key] === lowBand)?.share ?? 0;
  const lowEnd = cfg.records.find((d) => d.year === lastYear && d[cfg.key] === lowBand)?.share ?? 0;
  const highStart = cfg.records.find((d) => d.year === firstYear && d[cfg.key] === highBand)?.share ?? 0;
  const highEnd = cfg.records.find((d) => d.year === lastYear && d[cfg.key] === highBand)?.share ?? 0;

  if (isAiExperience) {
    careerSummary.textContent = `AI use: ${lowBand} went from ${fmtPct(lowStart)} (${firstYear}) to ${fmtPct(lowEnd)} (${lastYear}), while ${highBand} went from ${fmtPct(highStart)} to ${fmtPct(highEnd)}.`;
  } else {
    careerSummary.textContent = `${cfg.summary}: ${lowBand} went from ${fmtPct(lowStart)} (${firstYear}) to ${fmtPct(lowEnd)} (${lastYear}) and ${highBand} from ${fmtPct(highStart)} to ${fmtPct(highEnd)}.`;
  }
}

function drawSalaryChart() {
  const margin = { top: 108, right: 30, bottom: 56, left: 72 };
  const { g, innerWidth, innerHeight } = baseSvgSetup("#salary-chart", margin);
  const bands = data.salaryExperience.experienceBands;
  const records = data.salaryExperience.records.filter((row) => row.country === state.salaryCountry);
  const years = Array.from(new Set(records.map((d) => d.year))).sort((a, b) => a - b);

  if (!records.length) {
    g.append("text")
      .attr("x", innerWidth / 2)
      .attr("y", innerHeight / 2)
      .attr("text-anchor", "middle")
      .text("Insufficient data");
    salarySummary.textContent = "Select another country to compare pay.";
    return;
  }

  const byYear = years.map((year) => ({
    year,
    values: bands.map((band) => records.find((row) => row.year === year && row.experienceBand === band) ?? null),
  }));

  const x = d3.scalePoint().domain(bands).range([0, innerWidth]).padding(0.5);
  const maxSalary = d3.max(records, (d) => d.p75);
  const y = state.salaryScale === "log"
    ? d3.scaleLog().domain([1000, maxSalary * 1.12]).range([innerHeight, 0])
    : d3.scaleLinear().domain([0, maxSalary * 1.08]).range([innerHeight, 0]);

  const lineColors = d3.scaleOrdinal().domain(years).range(["#1d4ed8", "#14853d", "#db2777", "#c44a08", "#7c3aed", "#0f766e"]);

  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickFormat(band => band.replace(" years", "")));
  g.append("g")
    .call(
      d3.axisLeft(y)
        .ticks(state.salaryScale === "log" ? 6 : 7)
        .tickFormat((d) => fmtUsd.format(d)),
    );
  g.append("g")
    .call(d3.axisLeft(y).ticks(6).tickSize(-innerWidth).tickFormat(""))
    .attr("color", "#d5dce5")
    .select(".domain").remove();

  const line = d3.line()
    .defined((d) => d !== null)
    .x((d) => x(d.experienceBand))
    .y((d) => y(d.median));

  const series = g.selectAll("g.series")
    .data(byYear)
    .join("g")
    .attr("class", "series")
    .attr("stroke", (d) => lineColors(d.year))
    .attr("fill", (d) => lineColors(d.year));

  series.append("path")
    .attr("fill", "none")
    .attr("stroke-width", 2.3)
    .attr("d", (d) => line(d.values));

  series.selectAll("line.iqr")
    .data((d) => d.values.filter(Boolean))
    .join("line")
    .attr("class", "iqr")
    .attr("x1", (d) => x(d.experienceBand))
    .attr("x2", (d) => x(d.experienceBand))
    .attr("y1", (d) => y(d.p25))
    .attr("y2", (d) => y(d.p75))
    .attr("stroke-width", 1.2)
    .attr("opacity", 0.8);

  series.selectAll("circle")
    .data((d) => d.values.filter(Boolean))
    .join("circle")
    .attr("cx", (d) => x(d.experienceBand))
    .attr("cy", (d) => y(d.median))
    .attr("r", 3.4)
    .append("title")
    .text((d) => `${d.year} · ${d.experienceBand}
Median: ${fmtUsd.format(d.median)}
IQR: ${fmtUsd.format(d.p25)} - ${fmtUsd.format(d.p75)}
Sample: ${d.n.toLocaleString("en-US")}`);

  drawLegend(g, years.map(fmtYear), (year) => lineColors(+year), 0, -76, innerWidth);

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 45)
    .attr("text-anchor", "middle")
    .attr("fill", "#4b5563")
    .text("Years of experience");

  const latestYear = years[years.length - 1];
  const low = records.find((d) => d.year === latestYear && d.experienceBand === "0-2 years");
  const high = records.find((d) => d.year === latestYear && d.experienceBand === "15+ years");
  if (low && high) {
    const ratio = high.median / low.median;
    salarySummary.textContent = `${state.salaryCountry}: in ${latestYear}, median pay for 15+ years was ${ratio.toFixed(1)} times that for 0-2 years.`;
  } else {
    salarySummary.textContent = `${state.salaryCountry}: some groups have too few responses in the latest year.`;
  }
}

function renderAllCharts() {
  drawTechChart();
  drawWorkAiChart();
  drawCareerChart();
  drawSalaryChart();
}

function debounce(fn, wait = 150) {
  let timeout;
  return (...args) => {
    window.clearTimeout(timeout);
    timeout = window.setTimeout(() => fn(...args), wait);
  };
}

renderInsightCards();
initControls();
const navigation = createNavigation({
  scenes,
  pageButtons: scenePages,
  previousButton: scenePrevButton,
  nextButton: sceneNextButton,
  onSceneChange: () => window.requestAnimationFrame(renderAllCharts),
});
navigation.showFirstScene();
renderAllCharts();
window.addEventListener("resize", debounce(renderAllCharts));
