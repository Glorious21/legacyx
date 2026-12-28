import * as T from "three";
import { FUNDS } from "./funds";

/**
 * The home page's metal cards. One canvas sits behind the page, and scrolling moves the same four
 * cards through four arrangements ("chapters"): a deck, a grid, one card alone, and its back.
 */

type Pose = { x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number };
const AXES = ["x", "y", "z", "rx", "ry", "rz", "s"] as const;

type Card = { group: T.Group; solid: T.Mesh; shadow: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; now: Pose | null; speed: Pose };

export type StageOptions = {
  canvas: HTMLCanvasElement;
  /** The tall section whose scroll position drives the cards. */
  story: HTMLElement;
  /** Bottom edge of the opening text, in pixels. On phones the deck sits under it. */
  textBottom: (chapter: number) => number;
  /** Called on every frame with the chapter, from 0 to 3. Fractions are between chapters. */
  onChapter: (at: number) => void;
  /** Called when another fund comes to the front. */
  onFront: (index: number) => void;
};
export type Stage = { bring: (index: number) => void; checkIn: () => void; resize: () => void; dispose: () => void };

/** The fund with a beneficiary. It is the only card with a printed back. */
const ADA = 2;
const CARD_W = 3.4, CARD_H = CARD_W / 1.586, CORNER = 0.15, THICK = 0.045;
/** Artwork is drawn on a sheet this size, whatever size the texture really is. */
const SHEET_W = 1600, SHEET_H = Math.round(SHEET_W / 1.586);
const DEG = Math.PI / 180, TURN = Math.PI * 2;
const GROUND = "#08090a";
/** The view is always this many units tall. */
const VIEW = 10, FOV = 26;

const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const ease = (p: number, from: number, to: number) => {
  const t = clamp((p - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export async function createStage({ canvas, story, textBottom, onChapter, onFront }: StageOptions): Promise<Stage> {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const style = getComputedStyle(document.body);
  const display = style.getPropertyValue("--font-serif"), body = style.getPropertyValue("--font-body");
  // The cards are printed once, so their typefaces have to be here first.
  await Promise.all([document.fonts.load(`150px ${display}`), document.fonts.load(`600 58px ${body}`)]).catch(() => undefined);

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  renderer.setClearColor(GROUND);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(FOV, 1, 0.1, 80);
  camera.position.z = VIEW / 2 / Math.tan((FOV / 2) * DEG);

  /** Everything on the graphics card that has to be handed back. */
  const owned: { dispose: () => void }[] = [renderer];
  const own = <D extends { dispose: () => void }>(thing: D): D => { owned.push(thing); return thing; };

  scene.environment = own(studio(renderer)).texture;
  scene.add(new T.AmbientLight("#fff", 0.5));
  const sun = new T.DirectionalLight("#fff", 1.6);
  sun.position.set(-4, 7, 9);
  scene.add(sun);

  // ---------- Artwork ----------
  const scale = innerWidth <= 800 ? 0.66 : 1;
  const sheet = (paint: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas");
    c.width = Math.round(SHEET_W * scale);
    c.height = Math.round(SHEET_H * scale);
    const g = c.getContext("2d")!;
    g.scale(scale, scale);
    paint(g);
    return c;
  };
  const texture = (paint: (g: CanvasRenderingContext2D) => void, colour = false) => {
    const t = own(new T.CanvasTexture(sheet(paint)));
    t.anisotropy = 8;
    if (colour) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const fill = (g: CanvasRenderingContext2D, colour: string) => { g.fillStyle = colour; g.fillRect(0, 0, SHEET_W, SHEET_H); };

  /** Banknote engraving, faded out wherever there is something to read. */
  const engraving = (g: CanvasRenderingContext2D, petals: number, colour: string, width: number) => {
    const art = sheet((h) => {
      h.strokeStyle = colour;
      h.lineWidth = width;
      rosette(h, petals, SHEET_W * 0.63, SHEET_H * 0.43, SHEET_W * 0.34);
      h.globalCompositeOperation = "destination-out";
      const fade = (paint: CanvasGradient, solid: number) => {
        paint.addColorStop(solid, "#000");
        paint.addColorStop(1, "transparent");
        h.fillStyle = paint;
        h.fillRect(0, 0, SHEET_W, SHEET_H);
      };
      fade(h.createRadialGradient(SHEET_W - 160, 165, 117, SHEET_W - 160, 165, 260), 0);
      fade(h.createLinearGradient(0, SHEET_H, 0, SHEET_H * 0.6), 0.45);
      fade(h.createLinearGradient(0, 0, SHEET_W * 0.42, 0), 0.55);
    });
    g.drawImage(art, 0, 0, SHEET_W, SHEET_H);
  };

  const corners = texture((g) => {
    fill(g, "#000");
    g.fillStyle = "#fff";
    g.beginPath();
    g.roundRect(1, 1, SHEET_W - 2, SHEET_H - 2, (CORNER / CARD_W) * SHEET_W);
    g.fill();
  });

  const metal = ({ colour, ink, rough, petals }: (typeof FUNDS)[number]) => {
    const dark = ink === "#fff";
    // Green is roughness and blue is metalness. The thin streaks are the brushing.
    const brushed = texture((g) => {
      fill(g, `rgb(0,${Math.floor(rough * 255)},255)`);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(0,${Math.floor((rough + (Math.random() - 0.5) * 0.13) * 255)},255,.5)`;
        g.fillRect(0, Math.random() * SHEET_H, SHEET_W, 1 + Math.random() * 2);
      }
    });
    return own(new T.MeshPhysicalMaterial({
      metalness: 1, roughness: 1, anisotropy: 0.45, alphaMap: corners, alphaTest: 0.5,
      metalnessMap: brushed, roughnessMap: brushed,
      map: texture((g) => { fill(g, colour); engraving(g, petals, dark ? "rgba(255,255,255,.2)" : "rgba(30,18,0,.3)", 1.7); }, true),
      bumpMap: texture((g) => { fill(g, "#fff"); engraving(g, petals, "rgba(0,0,0,.75)", 2.2); }), bumpScale: 1.1,
    }));
  };

  const plateShape = own(bowedPlate());
  const bodyShape = own(new T.ExtrudeGeometry(outline(), {
    depth: THICK, bevelEnabled: true, bevelThickness: 0.011, bevelSize: 0.011, bevelOffset: -0.011, bevelSegments: 3, curveSegments: 14,
  }));
  bodyShape.translate(0, 0, -THICK / 2);

  /** Words are a separate, unlit layer, so a highlight can never wash them out. */
  const print = (fund: (typeof FUNDS)[number], back = false) => {
    const map = texture((g) => {
      g.fillStyle = g.strokeStyle = fund.ink;
      g.lineWidth = 3;
      const title = (text: string, size: number, y: number) => {
        g.font = `${size}px ${display}`;
        g.fillText(text, 105, y);
        g.strokeText(text, 105, y);
      };
      if (back) {
        title(`For ${fund.name}`, 170, 235);
        g.font = `600 76px ${body}`;
        g.fillText("Open with your fingerprint.", 108, SHEET_H - 205);
        g.fillText("Nothing else to remember.", 108, SHEET_H - 100);
        return;
      }
      title(fund.name, 160, 225);
      g.font = `600 150px ${body}`;
      g.letterSpacing = "-7px";
      g.fillText(fund.amount, 100, SHEET_H - 105);
      g.letterSpacing = "0px";
      g.font = `600 112px ${body}`;
      g.textAlign = "right";
      g.fillText(fund.share, SHEET_W - 104, SHEET_H - 106);
      crossedCards(g, SHEET_W - 160, 165, 130);
    }, true);
    const mesh = new T.Mesh(plateShape, own(new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.94 })));
    mesh.renderOrder = 2;
    return mesh;
  };

  const shadowMap = texture((g) => {
    // Drawn off the sheet, so only its soft shadow lands on it. Safari has no canvas blur filter.
    g.shadowColor = "rgba(0,0,0,.95)";
    g.shadowBlur = 180 * scale;
    g.shadowOffsetX = 4000 * scale;
    g.fillStyle = "#000";
    g.fillRect(230 - 4000, 190, SHEET_W - 460, SHEET_H - 380);
  });
  const shadowShape = own(new T.PlaneGeometry(CARD_W * 1.32, CARD_H * 1.42));

  // ---------- Cards ----------
  const world = new T.Group();
  scene.add(world);
  const cards: Card[] = FUNDS.map((fund, i) => {
    const group = new T.Group();
    const edge = new T.Mesh(bodyShape, own(new T.MeshPhysicalMaterial({ color: fund.colour, metalness: 1, roughness: fund.rough * 0.8 })));
    const face = metal(fund);
    const plate = new T.Mesh(plateShape, face);
    plate.position.z = THICK / 2 + 0.0125;
    const words = print(fund);
    words.position.z = THICK / 2 + 0.02;
    group.add(edge, plate, words);
    if (i === ADA) {
      const back = new T.Mesh(plateShape, face), backWords = print(fund, true);
      back.rotation.y = backWords.rotation.y = Math.PI;
      back.position.z = -THICK / 2 - 0.0125;
      backWords.position.z = -THICK / 2 - 0.02;
      group.add(back, backWords);
    }
    const shadow = new T.Mesh(shadowShape, own(new T.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: 0.9 })));
    shadow.position.set(0.12, -0.24, -0.2);
    group.add(shadow);
    edge.userData.index = i;
    world.add(group);
    return { group, solid: edge, shadow, now: null, speed: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 0 } };
  });

  // A huge engraving far behind the cards, drawn as real lines.
  const guilloche = new T.Group();
  const line = own(new T.LineBasicMaterial({ color: "#c9a56b", transparent: true, opacity: 0.085 }));
  for (let c = 0; c < 44; c++) {
    const points: T.Vector3[] = [], way = c % 2 ? 1 : -1, ring = c >> 1;
    for (let a = 0; a <= 1100; a++) {
      const t = (a / 1100) * TURN;
      const r = 3.4 + ring * 0.2 + (0.3 + ring * 0.012) * Math.cos(22 * t + way * ring * 0.24);
      points.push(new T.Vector3(r * Math.cos(t), r * Math.sin(t), 0));
    }
    guilloche.add(new T.Line(own(new T.BufferGeometry().setFromPoints(points)), line));
  }
  guilloche.position.z = -7;
  scene.add(guilloche);

  // ---------- Where each card goes ----------
  let width = 1, height = 1, wide = 1, phone = false, deckTop = 0, ownTop = 0;
  let ratio = Math.min(devicePixelRatio, 1.75);
  let at = 0, spin = 0;
  /** Front to back. It opens with a shuffle that ends on Ada. */
  const order = still ? [2, 1, 0, 3] : [3, 1, 0, 2];
  /** When each card's trip over the top of the deck ends. */
  const lifted = [0, 0, 0, 0];

  const pose = (chapter: number, i: number, slot: number): Pose => {
    if (chapter === 0) {
      if (phone) {
        // The back card is the highest, and being further away moves it up the screen. The whole deck fits under the buttons.
        const far = (camera.position.z + 2.1) / camera.position.z;
        const s = Math.min((wide * 0.8) / CARD_W, ((deckTop - 0.3) * far + 4) / (CARD_H * 1.82));
        return { x: slot * 0.05, y: -4 + CARD_H * s * 0.56 + slot * CARD_H * s * 0.25, z: -slot * 0.7, rx: -10, ry: -9, rz: 2 - slot * 1.2, s };
      }
      return { x: wide * 0.205 + slot * 0.62, y: -1.25 + slot * 0.98, z: 1.2 - slot * 1.55, rx: -14, ry: -27, rz: 5.5, s: Math.min(1.62, wide * 0.098) };
    }
    if (chapter === 1) {
      const s = phone ? Math.min((wide * 0.44) / CARD_W, 0.62) : Math.min(1.02, wide * 0.0635);
      const gapX = phone ? wide * 0.235 : CARD_W * s * 0.54, gapY = CARD_H * s * (phone ? 0.58 : 0.6);
      return {
        x: (phone ? 0 : wide * 0.245) + (i % 2 ? gapX : -gapX), y: (phone ? -1.75 : 0) + (i < 2 ? gapY : -gapY),
        z: 0, rx: -6, ry: phone ? 0 : -10, rz: 0, s,
      };
    }
    const s = phone ? Math.min((wide * 0.78) / CARD_W, 1.35, (ownTop + 3.2) / (CARD_H * 1.1)) : Math.min(1.95, wide * 0.117);
    const x = phone ? 0 : wide * 0.225, y = phone ? Math.min(-1.9, ownTop - 1.15 - CARD_H * s * 0.5) : 0.1;
    if (i === ADA) {
      return chapter === 2 ? { x, y, z: 1.5, rx: -10, ry: -24 + spin, rz: 4, s } : { x, y, z: 1.5, rx: -7, ry: -198, rz: -4, s };
    }
    const k = [0, 1, 0, 2][i]!;
    return chapter === 2
      ? { x: x + (k - 1) * 0.75 + 0.5, y: y + (phone ? 0.35 + k * 0.2 : 0.5 + k * 0.35), z: -2.4 - k * 0.9, rx: -10, ry: -24, rz: 9 - k * 8, s: s * 0.9 }
      : { x: x + (k - 1) * 2.5, y: -9 - k, z: -3, rx: -40, ry: -30, rz: (k - 1) * 30, s: s * 0.9 };
  };

  const resize = () => {
    width = innerWidth;
    height = innerHeight;
    phone = width <= 800;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    wide = (VIEW * width) / height;
    deckTop = phone ? VIEW / 2 - (textBottom(0) / height) * VIEW : 0;
    ownTop = phone ? VIEW / 2 - (textBottom(2) / height) * VIEW : 0;
    line.opacity = phone ? 0.05 : 0.085;
    guilloche.position.x = phone ? 0 : wide * 0.3;
    guilloche.position.y = phone ? -5.2 : 0;
  };

  // ---------- Shuffling ----------
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (job: () => void, ms: number) => {
    const id = setTimeout(() => { timers.delete(id); job(); }, ms);
    timers.add(id);
  };
  const sendBack = () => {
    lifted[order[0]!] = performance.now() + (still ? 0 : 620);
    later(() => {
      order.push(order.shift()!);
      onFront(order[0]!);
    }, still ? 0 : 190);
  };
  let shuffling = false;
  const bring = (index: number, tapped = false) => {
    if (shuffling || at > 0.3) return;
    const depth = order.indexOf(index) || (tapped ? 1 : 0);
    if (!depth) return;
    shuffling = true;
    for (let n = 0; n < depth; n++) later(sendBack, n * (still ? 0 : 230));
    later(() => { shuffling = false; }, still ? 30 : depth * 230 + 430);
  };

  // ---------- Pointer ----------
  const ray = new T.Raycaster(), spot = new T.Vector2();
  let mouseX = 0, mouseY = 0, hovered = -1;
  let drag: { index: number; x: number; scroll: number; moved: number } | null = null;
  const under = (e: PointerEvent): number => {
    spot.set((e.clientX / width) * 2 - 1, 1 - (e.clientY / height) * 2);
    ray.setFromCamera(spot, camera);
    const hit = ray.intersectObjects(cards.map((card) => card.solid))[0];
    return hit ? (hit.object.userData.index as number) : -1;
  };
  /** Text and buttons sit above the canvas, so only the empty parts of the story reach the cards. */
  const onStory = (e: PointerEvent) =>
    at < 0.3 && e.target instanceof Element && story.contains(e.target) && !e.target.closest("a, button");
  const move = (e: PointerEvent) => {
    mouseX = e.clientX / width - 0.5;
    mouseY = e.clientY / height - 0.5;
    if (drag) { drag.moved = e.clientX - drag.x; return; }
    hovered = e.pointerType === "mouse" && onStory(e) ? under(e) : -1;
    story.style.cursor = hovered >= 0 ? "pointer" : "";
  };
  const down = (e: PointerEvent) => {
    if (!onStory(e)) return;
    const index = under(e);
    if (index >= 0) drag = { index, x: e.clientX, scroll: scrollY, moved: 0 };
  };
  const up = () => {
    if (drag && Math.abs(scrollY - drag.scroll) <= 6) bring(drag.index, true);
    drag = null;
  };
  const cancel = () => { drag = null; };
  addEventListener("pointermove", move);
  addEventListener("pointerdown", down);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", cancel);
  addEventListener("resize", resize);
  resize();

  // ---------- Every frame ----------
  const STEP = 1000 / 60;
  let frame = 0, last = 0, began = 0, owed = 0, slow = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    if (document.hidden) return;
    began ||= now;
    const passed = now - (last || now - 17);
    last = now;
    // The springs always advance in the same small steps, so they move alike on every screen.
    owed = Math.min(owed + passed, 68);
    const steps = Math.floor(owed / STEP);
    owed -= steps * STEP;
    // A device that can't keep up gets fewer pixels instead of fewer frames.
    if (now - began > 1500) {
      slow = passed > 26 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 40 && ratio > 1) {
        ratio = Math.max(1, ratio - 0.35);
        slow = 0;
        resize();
      }
    }

    const box = story.getBoundingClientRect();
    if (box.bottom < 0) return;
    const progress = clamp(-box.top / (box.height - height));
    at = ease(progress, 0.06, 0.24) + ease(progress, 0.36, 0.54) + ease(progress, 0.68, 0.87);
    if (still) at = Math.round(at);
    onChapter(at);

    const from = Math.min(2, Math.floor(at)), t = at - from;
    cards.forEach((card, i) => {
      const slot = order.indexOf(i);
      const goal = pose(from, i, slot);
      if (t) {
        const next = pose(from + 1, i, slot);
        for (const k of AXES) goal[k] += (next[k] - goal[k]) * t;
        goal.z += Math.sin(t * Math.PI) * i * 0.5;
      }
      if (at < 0.3) {
        const left = lifted[i]! - now;
        if (left > 0) {
          // Up and over the deck, then down behind it, so it never cuts through another card.
          const back = pose(0, i, 3), rising = left > 270;
          goal.x = back.x - 0.7 * back.s;
          goal.y = back.y + CARD_H * back.s * (phone ? 0.1 : 0.52);
          goal.z = rising ? pose(0, i, 0).z + 0.7 : back.z - 0.5;
          goal.rz += rising ? 9 : 4;
          goal.rx -= rising ? 12 : 0;
        }
        if (hovered === i && !drag) { goal.y += 0.16; goal.z += 0.12; }
        if (drag?.index === i) goal.x += (drag.moved / height) * VIEW * 0.6;
      }

      if (!card.now) {
        card.now = { ...goal };
        if (!still) { card.now.y -= 9 + slot; card.now.x += 2; card.now.rx -= 50; card.now.rz += 25; }
      }
      const { group, now: place, speed } = card;
      if (still) Object.assign(place, goal);
      else for (let n = 0; n < steps; n++) {
        for (const k of AXES) {
          speed[k] = (speed[k] + (goal[k] - place[k]) * 0.055) * 0.73;
          place[k] += speed[k];
        }
      }
      const drift = still ? 0 : Math.sin(now / 1500 + i * 1.3);
      group.position.set(place.x, place.y + drift * 0.035, place.z);
      group.rotation.set((place.rx + drift * 0.5) * DEG, place.ry * DEG, place.rz * DEG);
      group.scale.setScalar(place.s);
      const shade = card.shadow.material;
      shade.opacity += ((lifted[i]! > now - 300 ? 0 : 0.9) - shade.opacity) * 0.12;
      card.shadow.visible = Math.cos(place.ry * DEG) > 0.2 && at < 2.6;
    });
    if (!still) {
      world.rotation.y += (mouseX * 0.16 - world.rotation.y) * 0.06;
      world.rotation.x += (mouseY * 0.09 - world.rotation.x) * 0.06;
      guilloche.rotation.z = now / 90_000 + at * 0.35;
    }
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(draw);
  onFront(order[0]!);
  if (!still) later(() => bring(ADA), 1150);

  return {
    bring,
    checkIn: () => { spin = still ? 0 : spin + 360; },
    resize,
    dispose: () => {
      cancelAnimationFrame(frame);
      for (const id of timers) clearTimeout(id);
      removeEventListener("pointermove", move);
      removeEventListener("pointerdown", down);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", cancel);
      removeEventListener("resize", resize);
      for (const thing of owned.reverse()) thing.dispose();
    },
  };
}

/** Softboxes in a dark room. The metal shows nothing but these. */
function studio(renderer: T.WebGLRenderer): T.WebGLRenderTarget {
  const room = new T.Scene();
  room.background = new T.Color("#050506");
  /** x, y, z, width, height, brightness, colour */
  const boxes: [number, number, number, number, number, number, string?][] = [
    [0, 1, 17, 34, 18, 0.3, "#fff3e4"], [-6, 3, 15, 4.5, 16, 1.5], [4.5, 2, 15, 2.4, 16, 2.1, "#fff4e4"],
    [-1, 8, 13, 24, 3, 1.7], [0, 9, 4, 14, 3, 5], [-9, 2, 6, 2.2, 10, 7, "#dfe8ff"],
    [8, 1, 8, 4, 9, 2.4, "#fff1dc"], [-2, -7, 9, 14, 2.5, 1.6], [2, 3, 14, 5, 1.6, 5], [0, 0, -12, 20, 8, 0.5],
  ];
  const parts: { dispose: () => void }[] = [];
  for (const [x, y, z, w, h, light, colour = "#fff"] of boxes) {
    const shape = new T.PlaneGeometry(w, h);
    const glow = new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(light), side: T.DoubleSide });
    const box = new T.Mesh(shape, glow);
    box.position.set(x, y, z);
    box.lookAt(0, 0, 0);
    room.add(box);
    parts.push(shape, glow);
  }
  const generator = new T.PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.025);
  generator.dispose();
  for (const part of parts) part.dispose();
  return target;
}

function outline(): T.Shape {
  const s = new T.Shape(), x = -CARD_W / 2, y = -CARD_H / 2, r = CORNER;
  s.moveTo(x + r, y);
  s.lineTo(x + CARD_W - r, y);
  s.absarc(x + CARD_W - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + CARD_W, y + CARD_H - r);
  s.absarc(x + CARD_W - r, y + CARD_H - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + CARD_H);
  s.absarc(x + r, y + CARD_H - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

/** A flat plate lit as if it were slightly domed, so light rolls across it instead of blinking on and off. */
function bowedPlate(): T.PlaneGeometry {
  const plate = new T.PlaneGeometry(CARD_W, CARD_H, 36, 22);
  const place = plate.getAttribute("position"), normal = plate.getAttribute("normal"), v = new T.Vector3();
  for (let i = 0; i < place.count; i++) {
    v.set(place.getX(i) * 0.15, place.getY(i) * 0.17, 1).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  return plate;
}

function rosette(g: CanvasRenderingContext2D, petals: number, cx: number, cy: number, size: number) {
  for (let c = 0; c < 52; c++) {
    const way = c % 2 ? 1 : -1, ring = c >> 1;
    g.beginPath();
    for (let a = 0; a <= 900; a++) {
      const t = (a / 900) * TURN;
      const r = size * (0.2 + ring * 0.029) + size * (0.035 + ring * 0.0016) * Math.cos(petals * 2 * t + way * ring * 0.24);
      g[a ? "lineTo" : "moveTo"](cx + r * Math.cos(t), cy + r * Math.sin(t));
    }
    g.closePath();
    g.stroke();
  }
}

/** The logo's X: one card laid over another, with a gap cut where they cross. */
function crossedCards(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const lean = 38 * DEG;
  const bar = (angle: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.beginPath();
    g.roundRect(-size * 0.115, -size * 0.5, size * 0.23, size, size * 0.055);
    g.fill();
    g.restore();
  };
  bar(-lean);
  g.save();
  g.globalCompositeOperation = "destination-out";
  g.translate(x, y);
  g.rotate(lean);
  g.fillRect(-size * 0.17, -size * 0.7, size * 0.34, size * 1.4);
  g.restore();
  bar(lean);
}
