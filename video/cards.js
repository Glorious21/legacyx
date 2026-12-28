// The site's metal card (apps/web/src/components/cards/scene.ts), set up for a film: no clock, no pointer, seeded brushing.
import * as T from "three";
const CARD_W = 3.4, CARD_H = CARD_W / 1.586, CORNER = 0.15, THICK = 0.045, SHEET_W = 1600, SHEET_H = Math.round(SHEET_W / 1.586);
export const DEG = Math.PI / 180, VIEW = 10; const TURN = Math.PI * 2, FOV = 26;
let seed = 11; const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

export function createStage(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setSize(1920, 1080, false); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = .88; renderer.setClearColor("#08090a");
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(FOV, 16 / 9, .1, 80); camera.position.z = VIEW / 2 / Math.tan(FOV / 2 * DEG);
  scene.environment = studio(renderer).texture;
  const ambient = new T.AmbientLight("#fff", .5), sun = new T.DirectionalLight("#fff", 1.6); sun.position.set(-4, 7, 9); scene.add(ambient, sun);
  const texture = (paint, colour) => {
    const c = document.createElement("canvas"); c.width = SHEET_W; c.height = SHEET_H; paint(c.getContext("2d"));
    const t = new T.CanvasTexture(c); t.anisotropy = 16; if (colour) t.colorSpace = T.SRGBColorSpace; return t;
  };
  const fill = (g, colour) => { g.fillStyle = colour; g.fillRect(0, 0, SHEET_W, SHEET_H); };
  const engraving = (g, petals, colour, width) => {
    const c = document.createElement("canvas"); c.width = SHEET_W; c.height = SHEET_H; const h = c.getContext("2d");
    h.strokeStyle = colour; h.lineWidth = width; rosette(h, petals, SHEET_W * .63, SHEET_H * .43, SHEET_W * .34); h.globalCompositeOperation = "destination-out";
    const fade = (p, solid) => { p.addColorStop(solid, "#000"); p.addColorStop(1, "transparent"); h.fillStyle = p; h.fillRect(0, 0, SHEET_W, SHEET_H); };
    fade(h.createRadialGradient(SHEET_W - 160, 165, 117, SHEET_W - 160, 165, 260), 0); fade(h.createLinearGradient(0, SHEET_H, 0, SHEET_H * .6), .45); fade(h.createLinearGradient(0, 0, SHEET_W * .42, 0), .55);
    g.drawImage(c, 0, 0);
  };
  const corners = texture((g) => { fill(g, "#000"); g.fillStyle = "#fff"; g.beginPath(); g.roundRect(1, 1, SHEET_W - 2, SHEET_H - 2, CORNER / CARD_W * SHEET_W); g.fill(); });
  const plateShape = bowedPlate(), bodyShape = new T.ExtrudeGeometry(outline(), { depth: THICK, bevelEnabled: true, bevelThickness: .011, bevelSize: .011, bevelOffset: -.011, bevelSegments: 3, curveSegments: 14 });
  bodyShape.translate(0, 0, -THICK / 2);
  const words = (ink, lines) => {
    const map = texture((g) => {
      g.fillStyle = g.strokeStyle = ink; g.lineWidth = 3;
      for (const [text, x, y, font, align = "left"] of lines) { g.font = font; g.textAlign = align; g.fillText(text, x, y); if (font.includes("Marcellus")) g.strokeText(text, x, y); }
      if (lines.mark !== false) crossedCards(g, SHEET_W - 160, 165, 130);
    }, true);
    const mesh = new T.Mesh(plateShape, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, opacity: .94 })); mesh.renderOrder = 2; return mesh;
  };
  /** `front` and `back` are lists of [text, x, y, font, align]. */
  function card({ colour, ink, rough, petals, front, back }) {
    const group = new T.Group(), dark = ink === "#fff";
    const brushed = texture((g) => { fill(g, `rgb(0,${Math.floor(rough * 255)},255)`); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,${Math.floor((rough + (random() - .5) * .13) * 255)},255,.5)`; g.fillRect(0, random() * SHEET_H, SHEET_W, 1 + random() * 2); } });
    const face = new T.MeshPhysicalMaterial({ metalness: 1, roughness: 1, anisotropy: .45, alphaMap: corners, alphaTest: .5, metalnessMap: brushed, roughnessMap: brushed,
      map: texture((g) => { fill(g, colour); engraving(g, petals, dark ? "rgba(255,255,255,.2)" : "rgba(30,18,0,.3)", 1.7); }, true),
      bumpMap: texture((g) => { fill(g, "#fff"); engraving(g, petals, "rgba(0,0,0,.75)", 2.2); }), bumpScale: 1.1 });
    group.add(new T.Mesh(bodyShape, new T.MeshPhysicalMaterial({ color: colour, metalness: 1, roughness: rough * .8 })));
    const inks = [];
    for (const [lines, side] of [[front, 1], [back || [], -1]]) {
      const plate = new T.Mesh(plateShape, face), print = words(ink, lines); plate.position.z = side * (THICK / 2 + .0125); print.position.z = side * (THICK / 2 + .02);
      if (side < 0) plate.rotation.y = print.rotation.y = Math.PI; group.add(plate, print); inks.push(print.material);
    }
    scene.add(group); group.visible = false; return { group, inks };
  }
  const guilloche = new T.Group(), line = new T.LineBasicMaterial({ color: "#c9a56b", transparent: true, opacity: .085 });
  for (let c = 0; c < 44; c++) { const p = [], way = c % 2 ? 1 : -1, ring = c >> 1; for (let a = 0; a <= 1100; a++) { const t = a / 1100 * TURN, r = 3.4 + ring * .2 + (.3 + ring * .012) * Math.cos(22 * t + way * ring * .24); p.push(new T.Vector3(r * Math.cos(t), r * Math.sin(t), 0)); } guilloche.add(new T.Line(new T.BufferGeometry().setFromPoints(p), line)); }
  guilloche.position.z = -7; scene.add(guilloche);
  /** light: 1 is the site's own lighting, 0 is a dark room. turn: moves the softboxes, so light runs over the metal. */
  const draw = ({ light, turn, lines, spin }) => {
    scene.environmentIntensity = light; ambient.intensity = .5 * light; sun.intensity = 1.6 * light; scene.environmentRotation.set(0, turn * DEG, 0);
    line.opacity = .085 * lines; guilloche.rotation.z = spin; renderer.render(scene, camera);
  };
  return { card, draw };
}
function studio(renderer) {
  const room = new T.Scene(); room.background = new T.Color("#050506");
  for (const [x, y, z, w, h, light, colour = "#fff"] of [[0, 1, 17, 34, 18, .3, "#fff3e4"], [-6, 3, 15, 4.5, 16, 1.5], [4.5, 2, 15, 2.4, 16, 2.1, "#fff4e4"], [-1, 8, 13, 24, 3, 1.7], [0, 9, 4, 14, 3, 5], [-9, 2, 6, 2.2, 10, 7, "#dfe8ff"], [8, 1, 8, 4, 9, 2.4, "#fff1dc"], [-2, -7, 9, 14, 2.5, 1.6], [2, 3, 14, 5, 1.6, 5], [0, 0, -12, 20, 8, .5]]) {
    const box = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(light), side: T.DoubleSide })); box.position.set(x, y, z); box.lookAt(0, 0, 0); room.add(box);
  }
  return new T.PMREMGenerator(renderer).fromScene(room, .025);
}
function outline() { const s = new T.Shape(), x = -CARD_W / 2, y = -CARD_H / 2, r = CORNER, P = Math.PI; s.moveTo(x + r, y); s.lineTo(x + CARD_W - r, y); s.absarc(x + CARD_W - r, y + r, r, -P / 2, 0); s.lineTo(x + CARD_W, y + CARD_H - r); s.absarc(x + CARD_W - r, y + CARD_H - r, r, 0, P / 2); s.lineTo(x + r, y + CARD_H); s.absarc(x + r, y + CARD_H - r, r, P / 2, P); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, P, P * 1.5); return s; }
function bowedPlate() { const plate = new T.PlaneGeometry(CARD_W, CARD_H, 36, 22), p = plate.getAttribute("position"), n = plate.getAttribute("normal"), v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i) * .15, p.getY(i) * .17, 1).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return plate; }
function rosette(g, petals, cx, cy, size) { for (let c = 0; c < 52; c++) { const way = c % 2 ? 1 : -1, ring = c >> 1; g.beginPath(); for (let a = 0; a <= 900; a++) { const t = a / 900 * TURN, r = size * (.2 + ring * .029) + size * (.035 + ring * .0016) * Math.cos(petals * 2 * t + way * ring * .24); g[a ? "lineTo" : "moveTo"](cx + r * Math.cos(t), cy + r * Math.sin(t)); } g.closePath(); g.stroke(); } }
function crossedCards(g, x, y, size) { const lean = 38 * DEG, bar = (a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.roundRect(-size * .115, -size * .5, size * .23, size, size * .055); g.fill(); g.restore(); }; bar(-lean); g.save(); g.globalCompositeOperation = "destination-out"; g.translate(x, y); g.rotate(lean); g.fillRect(-size * .17, -size * .7, size * .34, size * 1.4); g.restore(); bar(lean); }
