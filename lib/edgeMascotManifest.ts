/**
 * Edge, the blue BuyFacts mascot. Every pose is served from the public S3 bucket;
 * none of these images live in /public.
 */
const BASE = "https://s3.buyfacts.com/buyfacts-public-assets/products-services";

export const EDGE_MASCOT = {
  Anger: `${BASE}/1795926062814-eivi51-Anger_Mirrored.webp`,
  Announcing: `${BASE}/1795926062319-7p4h6q-Announcing_Mirrored.webp`,
  Beckoning: `${BASE}/1795926062280-t8ydvh-Beckoning_Mirrored.webp`,
  Calm: `${BASE}/1795926065406-pfjxm5-Calm_Mirrored.webp`,
  Contempt: `${BASE}/1795926065702-2rvewi-Contempt_Mirrored.webp`,
  Inquisitive: `${BASE}/1795926066054-i9k8ca-Inquisitive_Mirrored.webp`,
  Itchy: `${BASE}/1795926067084-gm8i7b-Itchy_Mirrored.webp`,
  Listening: `${BASE}/1795926067467-3l0n7i-Listening_Mirrored.webp`,
  Lounging_Impatient: `${BASE}/1795926067885-yrlygd-Lounging_Impatient_Mirrored.webp`,
  Lounging_Tapping: `${BASE}/1795926068891-59wg9m-Lounging_Tapping_Mirrored.webp`,
  Pointing_Calm: `${BASE}/1795926069074-7nj2xb-Pointing_Calm_Mirrored.webp`,
  Pointing_Excitedly: `${BASE}/1795926069554-codnpa-Pointing_Excitedly_Mirrored.webp`,
  Presenting: `${BASE}/1795926070572-uy3auq-Presenting_Mirrored.webp`,
  Quizzical: `${BASE}/1795926070721-u5s4hv-Quizzical_Mirrored.webp`,
  Really: `${BASE}/1795926071250-uwr3ec-Really_Mirrored.webp`,
  Round_of_Applause_Please: `${BASE}/1795926072218-7xcv0m-Round_of_Applause_Please_Mirrored.webp`,
  Sad: `${BASE}/1795926072355-xwg2je-Sad_Mirrored.webp`,
  Sharing: `${BASE}/1795926072968-9ijmd6-Sharing_Mirrored.webp`,
  Sleepy: `${BASE}/1795926073902-3uk0af-Sleepy_Mirrored.webp`,
  Surprise: `${BASE}/1795926074015-1ds0jz-Surprise_Mirrored.webp`,
  Tired: `${BASE}/1795926074665-05i2em-Tired_Mirrored.webp`,
  Welcome_Folks: `${BASE}/1795926075565-ja2yfi-Welcome_Folks_Mirrored.webp`,
  Well: `${BASE}/1795926075852-qehxf6-Well_Mirrored.webp`,
} as const;

export type EdgePose = keyof typeof EDGE_MASCOT;

export interface EdgeTourStep {
  pose: EdgePose;
  title: string;
  body: string;
}

/** The MediaPlayer "Getting Started" tour, one Edge pose per step. */
export const EDGE_TOUR_STEPS: readonly EdgeTourStep[] = [
  {
    pose: "Welcome_Folks",
    title: "Welcome to BuyFacts",
    body: "This is your research and insight hub. Here is a quick look at how to find your way around.",
  },
  {
    pose: "Presenting",
    title: "Browse Topics",
    body: "Pick any topic or Great Eight card to launch its dedicated brief right here in the player.",
  },
  {
    pose: "Pointing_Excitedly",
    title: "Three Ways to Experience Every Brief",
    body: "Switch seamlessly between SEE IT for the video, HEAR IT for the audio, and READ IT for the document reader.",
  },
  {
    pose: "Round_of_Applause_Please",
    title: "Ready to Explore & Connect",
    body: "Finish the tour and start exploring, or jump straight to CONTACT US to talk with the BuyFacts team.",
  },
];

/** The step after `step`, stopping at the last one. */
export function nextTourStep(step: number): number {
  return Math.min(step + 1, EDGE_TOUR_STEPS.length - 1);
}

/** The step before `step`, stopping at the first one. */
export function prevTourStep(step: number): number {
  return Math.max(step - 1, 0);
}

export const EDGE_TOUR_DISMISSED_KEY = "buyfacts.edgeTour.dismissed";

type TourStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** window.localStorage, or undefined on the server or where reading it throws (sandboxed frames). */
export function safeLocalStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** True when the visitor chose "Don't show again". Storage can throw (privacy modes). */
export function isTourDismissed(storage: TourStorage | undefined): boolean {
  try {
    return storage?.getItem(EDGE_TOUR_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function setTourDismissed(storage: TourStorage | undefined, dismissed: boolean): void {
  try {
    if (dismissed) storage?.setItem(EDGE_TOUR_DISMISSED_KEY, "1");
    else storage?.removeItem(EDGE_TOUR_DISMISSED_KEY);
  } catch {
    // Not persisting the choice is harmless: the tour just shows again next visit.
  }
}
