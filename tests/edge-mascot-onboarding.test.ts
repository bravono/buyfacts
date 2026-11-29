import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  EDGE_MASCOT,
  EDGE_TOUR_DISMISSED_KEY,
  EDGE_TOUR_STEPS,
  isTourDismissed,
  nextTourStep,
  prevTourStep,
  setTourDismissed,
} from "../lib/edgeMascotManifest";

const ROOT = path.join(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

test("manifest maps all 23 Edge poses to s3.buyfacts.com, none in /public", () => {
  const urls = Object.values(EDGE_MASCOT);
  assert.equal(urls.length, 23);
  assert.equal(new Set(urls).size, 23, "every pose has its own URL");
  for (const url of urls) {
    assert.ok(url.startsWith("https://s3.buyfacts.com/"), url);
    assert.ok(url.endsWith(".webp"), url);
    assert.ok(!url.includes("/public/"), url);
  }
  const edgeFiles = fs
    .readdirSync(path.join(ROOT, "public"), { recursive: true })
    .map(String)
    .filter((f) => /_Mirrored\.(webp|png)$/i.test(f));
  assert.deepEqual(edgeFiles, [], "no Edge image is committed under public/");
});

test("tour has four steps with the approved poses", () => {
  assert.deepEqual(
    EDGE_TOUR_STEPS.map((s) => s.pose),
    ["Welcome_Folks", "Presenting", "Pointing_Excitedly", "Round_of_Applause_Please"],
  );
  assert.match(EDGE_TOUR_STEPS[2].body, /SEE IT.*HEAR IT.*READ IT/);
  assert.match(EDGE_TOUR_STEPS[3].body, /CONTACT US/);
});

test("step navigation moves forward and backward and stops at the ends", () => {
  let step = 0;
  step = prevTourStep(step);
  assert.equal(step, 0, "Back on the first step stays put");
  for (let i = 0; i < 10; i++) step = nextTourStep(step);
  assert.equal(step, EDGE_TOUR_STEPS.length - 1, "Next stops on the last step");
  step = prevTourStep(step);
  assert.equal(step, EDGE_TOUR_STEPS.length - 2);
});

test("Don't show again persists, clears, and survives a throwing storage", () => {
  const storage = memoryStorage();
  assert.equal(isTourDismissed(storage), false);
  setTourDismissed(storage, true);
  assert.equal(storage.getItem(EDGE_TOUR_DISMISSED_KEY), "1");
  assert.equal(isTourDismissed(storage), true);
  setTourDismissed(storage, false);
  assert.equal(isTourDismissed(storage), false);

  const broken = {
    getItem: () => { throw new Error("blocked"); },
    setItem: () => { throw new Error("blocked"); },
    removeItem: () => { throw new Error("blocked"); },
  };
  assert.equal(isTourDismissed(broken), false);
  assert.doesNotThrow(() => setTourDismissed(broken, true));
  assert.equal(isTourDismissed(undefined), false);
});

test("EdgeTour offers the tour controls and degrades when an image fails", () => {
  const tour = read("components/media/EdgeTour.tsx");
  for (const label of ["Skip Tour", "Back", "Next", "Finish Tour", "CONTACT US", "Don&apos;t show again"]) {
    assert.ok(tour.includes(label), `EdgeTour renders "${label}"`);
  }
  assert.ok(tour.includes("onError={() => setFailedSrc(mascotSrc)}"), "a failed image is dropped");
  assert.ok(tour.includes('aria-current={i === step ? "step" : undefined}'), "step dots mark the current step");
  assert.ok(/ArrowRight[\s\S]*ArrowLeft[\s\S]*Escape/.test(tour), "keyboard navigation");
});

test("MediaPlayer keeps the legacy welcome props and adds the tour trigger", () => {
  const player = read("components/MediaPlayer.tsx");
  assert.ok(player.includes("welcomeTitle?: string;"));
  assert.ok(player.includes("welcomeParagraphs?.map"), "legacy welcome copy still renders");
  assert.ok(player.includes("<EdgeTour"));
  assert.ok(player.includes("Getting Started Tour"));
});
