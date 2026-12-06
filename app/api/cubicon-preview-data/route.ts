import { NextResponse } from "next/server";
import { POST as livePost, OPTIONS, COMPLETION_MESSAGES } from "@/app/api/cubicon-data/route";
import { sanitizePublicPayload } from "@/lib/cubicon/scoring-engine";

// Preview-only wrapper: the /cubicon-preview bundle calls this instead of /api/cubicon-data,
// so the DB-less fallback can never leak into the live verification flow.
export { OPTIONS };

const DB_TIMEOUT_MS = 5000;

// 6 sample puzzles cycling the cube's 4 addressable screens, alternating spin direction.
const SAMPLE_PUZZLES = [
  { heading: "Puzzle 1 of 6", description: "Who is startled by the dog's howling? (Draw a circle)", screen: "Active_front", image: "/cubicon-app/arts/Puzzle1.webp", rotationDirection: "right", questionType: "drag" },
  { heading: "Puzzle 2 of 6", description: "Who needs a change of shirt after the wine spill? (click to choose)", screen: "Active_side_l", image: "/cubicon-app/arts/Puzzle2.webp", rotationDirection: "right", questionType: "click" },
  { heading: "Puzzle 3 of 6", description: "Where will his next beer be set down? (click to choose)", screen: "Active_back", image: "/cubicon-app/arts/Puzzle3.webp", rotationDirection: "right", questionType: "click" },
  { heading: "Puzzle 4 of 6", description: "Which pet is kept in a cage? (click to choose)", screen: "Active_side_r", image: "/cubicon-app/arts/Puzzle2.webp", rotationDirection: "left", questionType: "click" },
  { heading: "Puzzle 5 of 6", description: "Who is protecting the balloons from the survey bot? (click to choose)", screen: "Active_front", image: "/cubicon-app/arts/ballon.webp", rotationDirection: "left", questionType: "click" },
  { heading: "Puzzle 6 of 6", description: "Circle the mug that says \"Weird is Good\" (Draw a circle)", screen: "Active_side_l", image: "/cubicon-app/arts/Puzzle1.webp", rotationDirection: "left", questionType: "drag" },
];

function readSessionId(text: string): string {
  try {
    const raw = text.startsWith("data=") ? new URLSearchParams(text).get("data") ?? "" : text;
    return String(JSON.parse(raw).sessionId ?? "");
  } catch {
    return "";
  }
}

// Stateless: the current step is carried in the sessionId ("preview_<rand>_<step>").
function samplePayload(sessionId: string) {
  const m = /^preview_([a-z0-9]+)_(\d+)$/.exec(sessionId);
  const id = m?.[1] ?? Math.random().toString(36).slice(2, 9);
  const step = m ? Number(m[2]) + 1 : 0; // a known sessionId means an answer was just submitted
  const total = SAMPLE_PUZZLES.length;

  if (step >= total) {
    const last = SAMPLE_PUZZLES[total - 1];
    return sanitizePublicPayload({
      sessionId: `preview_${id}_${total - 1}`,
      sequenceId: null,
      sequenceTitle: "Cubicon Preview (sample data)",
      ofTasks: total,
      task: total,
      heading: COMPLETION_MESSAGES.success.heading,
      description: COMPLETION_MESSAGES.success.description,
      screen: last.screen,
      image: last.image,
      rotation: [0, 0, 0],
      rotationInterval: 0.1,
      rotationDirection: last.rotationDirection,
      isFinal: true,
      completed: true,
      passed: true,
      redirectUrl: "",
    });
  }

  const p = SAMPLE_PUZZLES[step];
  return sanitizePublicPayload({
    sessionId: `preview_${id}_${step}`,
    sequenceId: null,
    sequenceTitle: "Cubicon Preview (sample data)",
    ofTasks: total,
    task: step + 1,
    heading: p.heading,
    description: p.description,
    screen: p.screen,
    image: p.image,
    rotation: [0, 0, 0],
    rotationInterval: 15,
    rotationDirection: p.rotationDirection,
    isFinal: step === total - 1,
    completed: false,
    passed: false,
    redirectUrl: "",
    question_type: p.questionType,
    questionType: p.questionType,
  });
}

export async function POST(request: Request) {
  const text = await request.clone().text();
  const sessionId = readSessionId(text);

  // Sample sessions stay on sample data even if the DB comes back mid-run.
  if (process.env.DATABASE_URL && !sessionId.startsWith("preview_")) {
    try {
      const res = await Promise.race([
        livePost(request),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("DB timeout")), DB_TIMEOUT_MS)),
      ]);
      if (res.status < 500) return res;
    } catch (err) {
      console.warn("[cubicon-preview-data] live route failed, using sample data:", err);
    }
  }

  return NextResponse.json(samplePayload(sessionId), {
    headers: { "Access-Control-Allow-Origin": "*", "X-Cubicon-Data-Source": "sample" },
  });
}
