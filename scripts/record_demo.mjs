import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = process.env.SIGNAL_STACK_URL || "http://127.0.0.1:3000";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT_MP4 = path.resolve(process.cwd(), "docs", "SignalStack-Demo.mp4");
const EXTRACT_DIR = process.env.DEMO_EXTRACT_DIR || "";

function synthesizeWav(text, outPath) {
  const safeText = text.replace(/'/g, "''");
  const safeOut = outPath.replace(/'/g, "''");
  const psScript = `
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices = $synth.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name }
if ($voices -contains 'Microsoft Zira Desktop') { $synth.SelectVoice('Microsoft Zira Desktop') }
elseif ($voices -contains 'Microsoft David Desktop') { $synth.SelectVoice('Microsoft David Desktop') }
$synth.Rate = 0
$synth.SetOutputToWaveFile('${safeOut}')
$synth.Speak('${safeText}')
$synth.Dispose()
`;
  const res = spawnSync("powershell", ["-NoProfile", "-Command", psScript], {
    encoding: "utf-8",
  });
  if (res.status !== 0) {
    throw new Error(`TTS failed: ${res.stderr || res.stdout}`);
  }
}

function getWavDurationSec(wavPath) {
  const buf = fs.readFileSync(wavPath);
  const byteRate = buf.readUInt32LE(28);
  let pos = 12;
  while (pos + 8 <= buf.length) {
    const chunkId = buf.toString("ascii", pos, pos + 4);
    const chunkSize = buf.readUInt32LE(pos + 4);
    if (chunkId === "data" && byteRate > 0) {
      return chunkSize / byteRate;
    }
    pos += 8 + chunkSize + (chunkSize % 2);
  }
  return Math.max(5, (buf.length - 44) / 32000);
}

function runFfmpeg(args) {
  const res = spawnSync("ffmpeg", ["-y", ...args], { encoding: "utf-8" });
  if (res.status !== 0) {
    throw new Error(`ffmpeg failed: ${res.stderr}`);
  }
}

async function scrollAndSnap(page, tmpDir, prefix, scrollSteps = [0, 380, 760]) {
  const shots = [];
  for (let i = 0; i < scrollSteps.length; i++) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), scrollSteps[i]);
    await page.waitForTimeout(250);
    const p = path.join(tmpDir, `${prefix}_${i}.png`);
    await page.screenshot({ path: p });
    shots.push(p);
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  return shots;
}

const SCENES = [
  {
    id: "01_intro",
    caption: "1. Signal Stack — Turning Any Company Into a Monitored Intelligence Engine",
    narration:
      "Welcome to Signal Stack, an AI-powered Company Intelligence and Executive Briefing Engine built entirely on free and open-source tools. Instead of founders manually checking newsletters, regulatory portals, and competitor blogs every week, Signal Stack turns any company name and website into a continuously monitored intelligence layer. On the left sidebar, you can see three live monitored companies across distinct industries — MeetUniversity, PostHog, and Zerodha — with over two hundred real collected intelligence records already stored in SQLite.",
    run: async (page, tmpDir) => {
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /MeetUniversity/i }).first().click();
      await page.waitForTimeout(600);
      return scrollAndSnap(page, tmpDir, "01", [0, 260]);
    },
  },
  {
    id: "02_setup_profile",
    caption: "2. Company Setup & Initial Research: Verified Facts vs. Working Assumptions",
    narration:
      "The end-to-end workflow begins in Company Setup. Entering a company name and URL triggers polite, robots-compliant website crawling plus public API discovery via Hacker News and Wikipedia. Here on MeetUniversity's Intelligence Profile, notice how the engine strictly separates Verified Facts — each backed by an exact crawled source URL and snippet — from Working Assumptions marked with confidence levels. Below that, the structured Company Intelligence Profile captures business lines, customer segments, growth priorities, and material market drivers.",
    run: async (page, tmpDir) => {
      await page.getByRole("button", { name: /^New$/i }).first().click();
      await page.waitForTimeout(450);
      const s0 = path.join(tmpDir, "02_setup.png");
      await page.screenshot({ path: s0 });
      await page.getByRole("button", { name: /MeetUniversity/i }).first().click();
      await page.waitForTimeout(500);
      const rest = await scrollAndSnap(page, tmpDir, "02_prof", [0, 360, 760]);
      return [s0, ...rest];
    },
  },
  {
    id: "03_interview",
    caption: "3. Adaptive 10-Question Founder Interview With Dynamic Follow-Ups",
    narration:
      "Next is the Adaptive AI Interview. Rather than asking a static questionnaire, Signal Stack generates ten tailored questions referencing MeetUniversity's actual offerings, segments, and working assumptions. It asks one question at a time, remembers prior answers, lets founders skip confidential items, and supports editing responses anytime. Notice Question 3 here: because the founder's answer mentioned specific destination countries like the UK, Canada, Australia, and Germany, the engine automatically inserted an adaptive follow-up question probing country-level visa and regulatory alerts.",
    run: async (page, tmpDir) => {
      await page.getByRole("button", { name: /AI Interview/i }).first().click();
      await page.waitForTimeout(500);
      return scrollAndSnap(page, tmpDir, "03", [0, 380, 780]);
    },
  },
  {
    id: "04_signal_stack",
    caption: "4. Four-Pillar Signal Stack: Customers, Competitors, Market & Internal",
    narration:
      "From the calibrated profile, Signal Stack discovers and justifies sources across four categories. Under Customers, it monitors problem-first channels like Academia StackExchange, Study International, and UKCISA rather than vanity brand mentions. Under Competitors, it builds seven structured rival profiles — Yocket, Leverage Edu, IDP Education, LeapScholar, ApplyBoard, Shiksha, and upGrad Abroad — explaining why each rival matters. Under Market, it tracks authoritative regulatory and trade feeds like GOV.UK UKVI Atom, ICEF Monitor, and The PIE News. And under Internal Intelligence, founders can upload CSV, Excel, PDF, or text exports to surface objections, lost-deal reasons, and product requests.",
    run: async (page, tmpDir) => {
      await page.getByRole("button", { name: /Signal Stack/i }).first().click();
      await page.waitForTimeout(450);
      const shots = [];
      for (const [idx, label] of [
        [0, "A. Customers"],
        [1, "B. Competitors"],
        [2, "C. Market"],
        [3, "D. Internal Intelligence"],
      ]) {
        await page.getByRole("button", { name: new RegExp(label, "i") }).first().click();
        await page.waitForTimeout(400);
        const p = path.join(tmpDir, `04_${idx}.png`);
        await page.screenshot({ path: p });
        shots.push(p);
      }
      return shots;
    },
  },
  {
    id: "05_source_manager",
    caption: "5. Source Manager, Robots Compliance & Monthly Source-Health Audit",
    narration:
      "Signal Stack never crawls blindly. In Source Manager, every single source displays its justification, credibility score, HTTP status code, collected item count, and pause or approval controls. The Monthly Source-Health Audit checks for dead URLs, canonical duplicates, and declining-relevance feeds — here auditing all twenty-nine MeetUniversity sources as healthy with zero dead endpoints. Below, historical crawl runs record exact counts of sources checked, new signals collected, and SHA-256 duplicates skipped.",
    run: async (page, tmpDir) => {
      await page.getByRole("button", { name: /Source Manager/i }).first().click();
      await page.waitForTimeout(500);
      return scrollAndSnap(page, tmpDir, "05", [0, 420, 900]);
    },
  },
  {
    id: "06_context_shift",
    caption: "6. Context-Change Reassessment: Adapting Sources When Strategy Pivots",
    narration:
      "What happens when a company's strategy changes after initial setup? Returning to MeetUniversity's Company Profile, we tested a business context shift away from general UK undergraduate counseling toward Germany and Ireland STEM masters and B2B university recruitment. Look at the Context Reassessment Log: the engine compared every existing source against the updated profile, automatically paused five low-alignment sources such as UKCISA, retained twenty core sources, and added four new Germany and Europe aligned market and customer feeds, explaining every change.",
    run: async (page, tmpDir) => {
      await page.getByRole("button", { name: /Company Profile/i }).first().click();
      await page.waitForTimeout(500);
      return scrollAndSnap(page, tmpDir, "06", [920, 1250]);
    },
  },
  {
    id: "07_intelligence_feed",
    caption: "7. Intelligence Feed & 6-Dimension Signal Ranking With Evidence Separation",
    narration:
      "In the Intelligence Feed, all one hundred collected signals for MeetUniversity are ranked across six weighted dimensions: relevance, business impact, urgency, source credibility, recency, and novelty. Founders can filter by category, competitor, impact type, verification status, or minimum score. Crucially, each card separates the Verified Evidence Snippet on the left from the Strategic Interpretation and Business Impact on the right, while displaying independent Source Reliability, Evidence Strength, and Strategic Relevance scores alongside a direct external link.",
    run: async (page, tmpDir) => {
      await page.getByRole("button", { name: /Intelligence Feed/i }).first().click();
      await page.waitForTimeout(500);
      const s0 = path.join(tmpDir, "07_all.png");
      await page.screenshot({ path: s0 });
      await page.locator('select[aria-label="Filter by category"]').selectOption("market");
      await page.waitForTimeout(350);
      const rest = await scrollAndSnap(page, tmpDir, "07_mkt", [0, 420]);
      await page.locator('select[aria-label="Filter by category"]').selectOption("all");
      return [s0, ...rest];
    },
  },
  {
    id: "08_monday_brief",
    caption: "8. 10-Section Monday Morning Executive Brief & Action Tracking",
    narration:
      "The centerpiece deliverable is the ten-section Monday Morning Intelligence Brief. It opens with an Executive Summary of the top five developments — blending internal sales objections with live external data such as UK study visa drops and Australia's onshore visa fee hike. It continues through Customer Signals, Competitor Intelligence, Market Intelligence, Internal Business Intelligence, prioritized Opportunities, Risks and Threats, interactive Recommended Actions with owner tracking, What We Should Watch, and a full Source Appendix with publication dates and verification status. Users can copy email-ready Markdown or export the report in one click.",
    run: async (page, tmpDir) => {
      await page.getByRole("button", { name: /Monday Brief/i }).first().click();
      await page.waitForTimeout(500);
      return scrollAndSnap(page, tmpDir, "08", [0, 520, 1150, 1850, 2550]);
    },
  },
  {
    id: "09_reusability",
    caption: "9. Cross-Industry Reusability: PostHog (DevTools SaaS) & Zerodha (Fintech)",
    narration:
      "To prove Signal Stack is never hardcoded to a single company, let's switch to two completely different industries. First, PostHog in B2B Developer Tools and Product Analytics SaaS: Signal Stack automatically discovered Mixpanel, Amplitude, Statsig, LaunchDarkly, Sentry, and Datadog, crawled forty-six signals from GitHub Releases, Hacker News, and competitor blogs, and generated a SaaS-specific Monday Brief. Switching next to Zerodha in Indian Retail Fintech, the engine tracks Groww, Upstox, Angel One, and Dhan alongside primary SEBI and RBI regulatory RSS feeds, surfacing live derivatives margin and MTF circulars across sixty collected records.",
    run: async (page, tmpDir) => {
      await page.getByRole("button", { name: /PostHog/i }).first().click();
      await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Monday Brief/i }).first().click();
      await page.waitForTimeout(450);
      const pShots = await scrollAndSnap(page, tmpDir, "09_ph", [0, 460]);

      await page.getByRole("button", { name: /Zerodha/i }).first().click();
      await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Monday Brief/i }).first().click();
      await page.waitForTimeout(450);
      const zShots = await scrollAndSnap(page, tmpDir, "09_zd", [0, 460]);
      return [...pShots, ...zShots];
    },
  },
  {
    id: "10_automation_cost",
    caption: "10. Automated Weekly/Monthly Scheduling, Job Logs & $0 Free-Tier Stack",
    narration:
      "Finally, Automation and Settings gives founders control over briefing day, time zone, monitoring frequency, and monthly source-health audit scheduling backed by node-cron and HTTP cron endpoints. Automated and manual job runs log successes and any failures visibly in the dashboard. Under the hood, the zero-cost AI router runs out of the box with Deterministic NLP and supports optional free-tier keys for Gemini, Groq, OpenRouter, or local Ollama — delivering a complete, production-ready intelligence system at zero API cost.",
    run: async (page, tmpDir) => {
      await page.getByRole("button", { name: /MeetUniversity/i }).first().click();
      await page.waitForTimeout(400);
      await page.getByRole("button", { name: /Automation & Settings/i }).first().click();
      await page.waitForTimeout(500);
      return scrollAndSnap(page, tmpDir, "10", [0, 300]);
    },
  },
];

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "signal-stack-video-"));
  console.log("Working temp dir:", tmpDir);

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();

  const segmentFiles = [];
  let totalDuration = 0;

  for (const scene of SCENES) {
    console.log(`Recording scene ${scene.id}...`);
    const wavPath = path.join(tmpDir, `${scene.id}.wav`);
    synthesizeWav(scene.narration, wavPath);
    const dur = getWavDurationSec(wavPath) + 0.6;
    totalDuration += dur;

    const shots = await scene.run(page, tmpDir);
    const perShot = Math.max(2, dur / shots.length);

    // Create concat list for this scene's screenshots
    const imgListPath = path.join(tmpDir, `${scene.id}_imgs.txt`);
    const lines = [];
    for (let i = 0; i < shots.length; i++) {
      lines.push(`file '${shots[i].replace(/\\/g, "/")}'`);
      lines.push(`duration ${perShot.toFixed(3)}`);
    }
    lines.push(`file '${shots[shots.length - 1].replace(/\\/g, "/")}'`);
    fs.writeFileSync(imgListPath, lines.join("\n"), "utf-8");

    const rawVideo = path.join(tmpDir, `${scene.id}_raw.mp4`);
    const safeCaption = scene.caption
      .replace(/\\/g, "\\\\")
      .replace(/:/g, "\\:")
      .replace(/'/g, "\\'");

    runFfmpeg([
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      imgListPath,
      "-i",
      wavPath,
      "-vf",
      `scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,drawbox=x=0:y=668:w=1280:h=52:color=black@0.82:t=fill,drawtext=fontfile='C\\:/Windows/Fonts/segoeui.ttf':text='${safeCaption}':fontcolor=white:fontsize=20:x=(w-text_w)/2:y=684`,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-r",
      "24",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-t",
      dur.toFixed(3),
      rawVideo,
    ]);

    segmentFiles.push(rawVideo);
    console.log(`  Scene ${scene.id} done (${dur.toFixed(1)}s, ${shots.length} frames)`);
  }

  await browser.close();

  const concatPath = path.join(tmpDir, "all_segments.txt");
  fs.writeFileSync(
    concatPath,
    segmentFiles.map((f) => `file '${f.replace(/\\/g, "/")}'`).join("\n"),
    "utf-8"
  );

  fs.mkdirSync(path.dirname(OUT_MP4), { recursive: true });
  runFfmpeg([
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    concatPath,
    "-c",
    "copy",
    OUT_MP4,
  ]);

  if (EXTRACT_DIR) {
    fs.mkdirSync(EXTRACT_DIR, { recursive: true });
    for (const [idx, t] of [5, 70, 145, 220, 280, Math.max(10, Math.floor(totalDuration - 8))].entries()) {
      runFfmpeg([
        "-ss",
        String(t),
        "-i",
        OUT_MP4,
        "-frames:v",
        "1",
        path.join(EXTRACT_DIR, `frame_${idx + 1}.png`),
      ]);
    }
  }

  const stat = fs.statSync(OUT_MP4);
  console.log(
    `Generated ${OUT_MP4} — duration=${totalDuration.toFixed(1)}s (${(
      totalDuration / 60
    ).toFixed(2)} min), size=${(stat.size / (1024 * 1024)).toFixed(2)} MB`
  );

  fs.rmSync(tmpDir, { recursive: true, force: true });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
