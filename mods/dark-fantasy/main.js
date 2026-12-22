// The character's painting, alive, in a metal frame.
// The camera never moves: hair, cloak, leaves and light do.
// Each agent lights one rune on the leather plate:
// gold pulse = working, emerald = finished, dim = idle, red = needs you.
// While any agent needs you, the painting turns blood red.
// Click a lit rune to go to that agent; click the painting to see all of it.
import { View, div, image } from "gpui-kit";
import { agents, checking, closeOverlay, layoutOptions, openOverlay, props, run, settings } from "herdr";
import { current, memory, wholeSize } from "./scenes.js";

const ART = "mods/dark-fantasy";
// The framed painting: 252 x 342 inside a 268 px wide block, the plate under a 252 x 311 picture.
const FULL = 268, W = 252, PICTURE = 311, H = 342, PAD = 8, FOOT = 8, MAX_H = 620, RUNE = 30.5;
const RUNES = Array.from({ length: 10 }, (_, i) => [19.8 + 23.6 * i, PICTURE + 16]);
const URGENCY = { blocked: 0, working: 1, done: 2, idle: 3 };
const LABEL = { blocked: "needs you", working: "working", done: "finished", idle: "idle" };
const PULSE = { working: { from: 0.6, to: 1, period: 1900 }, blocked: { from: 0.4, to: 1, period: 1100 } };

export default class Watcher extends View {
  init() { this.width = FULL; }

  shown() {
    const all = agents().filter((a) => LABEL[a.status]);
    if (all.length <= RUNES.length) return all;
    return [...all].sort((a, b) => URGENCY[a.status] - URGENCY[b.status]).slice(0, RUNES.length);
  }

  resized(size, cx) {
    const width = size.width / (settings()?.zoom || 1);
    if (Math.abs(width - this.width) < 0.5) return;
    this.width = width;
    if (width >= 160 && !checking()) run("layout.resize", { id: "keep", px: Math.min(MAX_H, Math.round(((width - 2 * PAD) * H) / W) + FOOT) });
    cx.notify();
  }

  // The whole painting, opened from the sidebar. A click anywhere closes it.
  painting() {
    const c = current();
    return div().id("painting").size_full().p(6).rounded(10).bg(c.dark).cursor_pointer().on_click(() => closeOverlay(props().overlay))
      .child(div().size_full().p(2).rounded(6).bg(c.metal).child(image(c.painting).size_full().rounded(5)));
  }

  render() {
    if (props()?.painting) return this.painting();
    // The folded sidebar has no room for a painting.
    if (this.width < 160) return div().id("keep-root").size_full().on_size_change((size, cx) => this.resized(size, cx));
    const k = (this.width - 2 * PAD) / W, w = W * k, h = H * k, list = this.shown();
    const picture = (name) => image(name).absolute().left(0).top(0).w(w).h(PICTURE * k).rounded(6 * k);
    const layer = (id) => div().id(id).absolute().left(0).top(0).w(w).h(h);
    const c = current(), m = memory(c), centred = Math.abs(m.focus - m.home) < 1;
    const scene = div().absolute().left(PAD).bottom(FOOT).w(w).h(h);
    // The panel shows an upright slice of the wide painting; `focus` says which.
    const ph = PICTURE * k, pw = ph * m.ratio, left = -Math.max(0, Math.min(pw - w, (m.focus / 100) * pw - w / 2));
    const slice = (path) => div().absolute().left(0).top(0).w(w).h(ph).overflow_hidden().child(image(path).absolute().left(left).top(0).w(pw).h(ph));
    if (m.clip && centred && (c.still || layoutOptions().animate !== false)) scene.child(picture(layoutOptions().animate === false ? c.still : m.clip).id(`scene-${c.id}`));
    else scene.child(slice(c.painting));
    if (list.some((a) => a.status === "blocked"))
      scene.child(layer("blood-sun").child(c.id === "archer" && centred ? picture(`${ART}/sun-blood.png`) : slice(c.blood)).loop("opacity", { from: 0.55, to: 1, period: 2400 }));
    scene.child(image(c.frame).absolute().left(0).top(0).w(w).h(h));
    scene.child(div().id("open-painting").absolute().left(0).top(0).w(w).h((PICTURE - 4) * k).cursor_pointer().tooltip("See the whole painting")
      .on_click(() => openOverlay({ mod: "dark-fantasy", kind: "dialog", frame: "none", ...wholeSize(m.ratio), props: { painting: true } })));
    list.forEach((a, i) => {
      const [x, y] = RUNES[i], pulse = PULSE[a.status], s = RUNE * k;
      const rune = image(`${ART}/rune-${i}-${a.status}.png`).absolute().left(x * k - s / 2).top(y * k - s / 2).w(s).h(s);
      scene.child(pulse ? layer(`rune-${a.address}-${a.status}`).child(rune).loop("opacity", pulse) : rune);
      scene.child(div().id(`hit-${a.address}`).absolute().left((x - 11.5) * k).top((y - 12) * k).w(23 * k).h(24 * k).cursor_pointer()
        .tooltip(`${a.space_name} · ${a.program?.name ?? "agent"}: ${LABEL[a.status]}`)
        .on_click(() => run("pane.focus", { pane: a.pane })));
    });
    return div().id("keep-root").relative().size_full().overflow_hidden().on_size_change((size, cx) => this.resized(size, cx)).child(scene);
  }
}
