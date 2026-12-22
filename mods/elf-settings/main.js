// App-owned settings mod. Writes changes immediately; no Save step.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, Scrollbar, InputState, Input, Popup } from "gpui-base";
import { SCENES, current, memory, inside, wholeSize } from "./scenes.js";
import { layoutOptions as optionsNow, openOverlay, setShared, hc, exec, run, theme, themes, fonts, updates, telemetry, settings, layout, layoutOptions, layouts, shared, appHome, readTextFile, writeTextFile, playSound, props, closeOverlay, notify, window } from "herdr";

const I = (name) => `frame/settings/${name}.svg`;

const SECTIONS = [
  { id: "character", title: "Character", icon: "claude", about: "Who watches over your sidebar. Each one changes colors, lettering, backgrounds and icons." },
  { id: "look", title: "Look", icon: "settings", about: "Reading size, fonts and how the window is arranged." },
  { id: "alerts", title: "Alerts", icon: "clock", about: "What happens when an agent finishes or needs you." },
  { id: "machines", title: "Machines", icon: "server", about: "Your computers, reached over ssh." },
  { id: "updates", title: "Updates", icon: "square-pen", about: "Herdr and herdr-core versions." },
  { id: "privacy", title: "Privacy", icon: "terminal", about: "What leaves your computer, word for word." },
];


const LOOKS = { main: "Herdr", terminals: "Terminals", win98: "Herdr 98" };
const APPEARANCES = [
  [null, "System"],
  ["light", "Light"],
  ["dark", "Dark"],
];

// What the app uses when settings.json names no font (settings.rs).
const DEFAULT_FONT = "JetBrains Mono";
const DEFAULT_UI_FONT = "Geist";

export default class Settings extends View {
  init(_props, cx) {
    const asked = props()?.section;
    this.section = SECTIONS.some((s) => s.id === asked) ? asked : "character";
    this.picking = null; // "font" | "ui_font" | "wsl" while its list is open
    this.filter = "";
    this.fontInput = InputState.new({ placeholder: "Type to search fonts" });
    this.fontInput.on("change", (_e, cx) => { this.filter = this.fontInput.value(); cx.notify(); });
    this.renameInput = InputState.new();
    this.renameInput.on("focus", (_e, cx) => { this.renameFocused = true; cx.notify(); });
    this.renameInput.on("blur", (_e, cx) => { this.renameFocused = false; cx.notify(); });
    this.renameInput.on("change", (_e, cx) => { if (this.machineEdit?.action === "rename") this.machineEdit.name = this.renameInput.value(); cx.notify(); });
    this.renameInput.on("submit", (_e, cx) => {
      const edit = this.machineEdit;
      if (edit?.action === "rename") this.machineAction(edit.machine, "rename", cx, edit.name);
    });
    this.person = {};
    this.raw = null;
    this.previews = Object.create(null);
    this.previewsOf = "";
    this.layoutTitles = Object.create(null);
    this.showData = false;
    this.machineList = null;
    this.machineLoading = false;
    this.machineError = null;
    this.machineBusy = {};
    this.machineResults = {};
    this.machineEdit = null;
    this.machineNotice = null;
    this.wslDistros = [];
    this.wslListError = null;
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.spawn(async (cx) => {
      await this.load();
      if (this.section === "machines") await this.loadMachines();
      cx.notify();
    });
    // After "Check now": follow the look (the answer comes from the app), then
    // "Up to date" for a moment.
    cx.timer.every(300, (cx) => {
      if (!this.asked) return;
      if (updates().checking) this.asked = Date.now();
      else if (Date.now() - this.asked >= 3000) this.asked = null;
      cx.notify();
    });
    cx.timer.every(3000, (cx) => {
      if (this.section !== "machines") return;
      cx.spawn(async (cx) => {
        await this.loadMachines();
        cx.notify();
      });
    });
  }

  file() {
    return `${appHome()}/settings.json`;
  }

  // Each layout file may name itself and a picture of itself.
  loadPreviews(names, cx) {
    const key = names.join("\n");
    this.previewsOf = key;
    cx.spawn(async (cx) => {
      const previews = Object.create(null);
      const titles = Object.create(null);
      for (const name of names) {
        try {
          const { title, preview } = JSON.parse((await readTextFile(`${appHome()}/layouts/${name}.json`)) ?? "{}");
          if (typeof preview === "string" && preview) previews[name] = preview;
          if (typeof title === "string" && title.trim()) titles[name] = title.trim();
        } catch {}
      }
      if (this.previewsOf !== key) return;
      this.previews = previews;
      this.layoutTitles = titles;
      cx.notify();
    });
  }

  // `broken`: settings.json doesn't parse (mid-edit), or isn't an object, so
  // nothing may be written over it.
  async load() {
    this.raw = await readTextFile(this.file());
    try {
      const person = this.raw ? JSON.parse(this.raw) : {};
      this.broken = !person || typeof person !== "object" || Array.isArray(person);
      this.person = this.broken ? {} : person;
    } catch {
      this.person = {};
      this.broken = true;
    }
  }

  // Changes settings.json the way an agent would: read, change, write back
  // only if nobody changed it meanwhile (else read again and redo). Says so
  // when it couldn't.
  change(edit, cx) {
    cx.spawn(async (cx) => {
      const failed = await this.save(edit);
      if (failed) notify({ ...failed, level: "error" });
      cx.notify();
    });
  }

  // The toast saying why `edit` wasn't written, or null once it is.
  async save(edit) {
    let error;
    for (let attempt = 0; attempt < 3; attempt++) {
      let next;
      try {
        await this.load();
        if (this.broken) return { title: "settings.json has errors: fix it first" };
        next = JSON.parse(JSON.stringify(this.person));
        edit(next);
      } catch (e) {
        return { title: "Cannot read settings.json", body: String(e?.message ?? e) };
      }
      try {
        await writeTextFile(this.file(), JSON.stringify(next, null, 2) + "\n", this.raw);
        this.person = next;
        this.savedAt = Date.now();
        return null;
      } catch (e) {
        error = e;
      }
    }
    return { title: "Not saved to settings.json", body: String(error?.message ?? error) };
  }

  close() {
    closeOverlay(props().overlay);
  }

  // Pieces ---------------------------------------------------------------

  heading(t, text, count) {
    return h_flex().items_center().gap(7).px(2).pb(9).text_size(16.5).font_bold().text_color(t.foreground)
      .child(text)
      .when(count !== undefined, (el) => el.child(div().text_size(14).text_color(t.dim).child(String(count))));
  }

  caption(t, text) {
    return div().px(2).pt(9).text_size(13.5).line_height("20px").text_color(t.muted).child(text);
  }

  rows(t, rows) {
    return v_flex().w_full().children(rows.map((row, i) => i ? row.border_t(1).border_color(t.border) : row));
  }

  card(t, rows) {
    return this.rows(t, rows).rounded(10).border_1().border_color(t.border.slice(0, 7) + "80").bg(t.surface.slice(0, 7) + "8c");
  }

  group(t, title, rows, caption) {
    return v_flex().w_full()
      .child(this.heading(t, title))
      .child(this.card(t, rows))
      .when(Boolean(caption), (el) => el.child(this.caption(t, caption)));
  }

  // One setting: what it is on the left, the control on the right.
  row(t, title, about, control) {
    return h_flex().w_full().min_h(58).px(18).py(12).gap(16).items_center().flex_wrap()
      .child(v_flex().flex_grow(1).flex_basis(180).min_w(0).gap(2)
        .child(div().text_size(15.5).font_bold().text_color(t.foreground).child(title))
        .when(Boolean(about), (el) => el.child(div().text_size(14).line_height("20px").text_color(t.muted).child(about))))
      .child(div().flex_none().max_w_full().child(control));
  }

  button(t, id, label, onClick) {
    return div().id(id).px(13).py(6).rounded(7).border_1().border_color(t.border).bg(t.input).cursor_pointer()
      .text_size(14.5).font_bold().text_color(t.foreground).hover((s) => s.bg(t.selected)).on_click(onClick).child(label);
  }

  strong(t, id, label, onClick) {
    return div().id(id).px(14).py(7).rounded(7).bg(t.solid).cursor_pointer()
      .text_size(14.5).font_bold().text_color(t.solid_foreground).hover((s) => s.opacity(0.88)).on_click(onClick).child(label);
  }

  // − value +
  stepper(t, id, value, onMinus, onPlus) {
    const b = (k, label, f) =>
      div()
        .id(`${id}-${k}`)
        .w(28)
        .h(28)
        .flex()
        .items_center()
        .justify_center()
        .cursor_pointer()
        .text_size(16.5)
        .text_color(t.muted)
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click(f)
        .child(label);
    return h_flex()
      .items_center()
      .rounded(7)
      .border_1()
      .border_color(t.border)
      .bg(t.raised)
      .overflow_hidden()
      .child(b("minus", "\u2212", onMinus))
      .child(div().w(54).text_size(14.5).text_color(t.foreground).flex().justify_center().child(value))
      .child(b("plus", "+", onPlus));
  }

  // Says its state in words too, so off never looks like "nothing here".
  toggle(t, id, on, onClick) {
    return h_flex().id(id).gap(10).items_center().cursor_pointer().on_click(onClick)
      .child(div().text_size(14).font_bold().text_color(on ? t.foreground : t.dim).child(on ? "On" : "Off"))
      .child(div().w(44).h(24).rounded(12).p(2).border_1().border_color(on ? t.solid : t.border).bg(on ? t.solid : t.input).flex().items_center().when(on, (el) => el.justify_end())
        .child(div().size(18).rounded(9).bg(on ? t.solid_foreground : t.dim)));
  }

  // Character ------------------------------------------------------------

  remember(scene, change) { setShared(`elf.scene.${scene.id}`, change); }

  setOption(key, value, cx) {
    const name = shared("layout");
    this.change((p) => { p.layouts = { ...p.layouts, [name]: { ...(p.layouts?.[name] ?? {}), [key]: value } }; }, cx);
  }

  character(t, cx) {
    const c = current(), m = memory(c), HH = 270, W = Math.round(HH * m.ratio), slice = HH * 0.81, share = slice / W, left = Math.max(0, Math.min(W - slice, (m.focus / 100) * W - slice / 2));
    const still = !m.clip, animated = optionsNow().animate !== false, moved = Math.abs(m.focus - m.home) >= 1;
    const nudge = (d) => this.remember(c, { focus: inside(m.focus + d, share) });
    const hero = div().id("ch-hero").relative().w(W).h(HH).flex_none().rounded(8).overflow_hidden().bg(c.dark);
    hero.cursor_pointer().tooltip("Click what the panel should show")
      .on_mouse_down("left", (e) => { const x = e.local_position?.x; if (Number.isFinite(x)) this.remember(c, { focus: inside((x / (settings()?.zoom || 1) / W) * 100, share) }); })
      .child(image(c.painting).absolute().left(0).top(0).w(W).h(HH).rounded(8))
      .child(div().absolute().left(0).top(0).w(left).h(HH).bg("#00000070"))
      .child(div().absolute().left(left + slice).top(0).w(Math.max(0, W - left - slice)).h(HH).bg("#00000070"))
      .child(div().absolute().left(left).top(0).w(slice).h(HH).border_2().border_color(c.metal).rounded(6));
    const side = v_flex().flex_1().min_w(0).gap(5)
      .child(div().text_size(24).font_bold().text_color(t.foreground).child(c.name))
      .child(div().text_size(14.5).text_color(t.muted).child(c.place))
      .child(div().text_size(14.5).text_color(t.muted).child(`${c.mood} · set in ${c.font}`))
      .child(div().h(6));
    side.child(h_flex().w_full().justify_between().items_center().child(div().text_size(15).font_bold().text_color(t.foreground).child("Framing"))
      .child(h_flex().gap(6).child(this.button(t, "ch-left", "◀", () => nudge(-4))).child(this.button(t, "ch-right", "▶", () => nudge(4))).when(moved, (el) => el.child(this.button(t, "ch-centre", "Center", () => this.remember(c, null))))));
    side.child(h_flex().w_full().justify_between().items_center().pt(4).child(div().text_size(15).font_bold().text_color(t.foreground).child("Animated scene"))
      .child(still ? div().text_size(14).text_color(t.dim).child("Still picture only") : this.toggle(t, "ch-animate", animated, (_e, cx) => this.setOption("animate", !animated, cx))));
    if (!still && moved && animated) side.child(div().text_size(13.5).text_color(t.muted).child("The animation plays at the central framing."));
    side.child(h_flex().gap(8).pt(8).flex_wrap().child(this.button(t, "ch-whole", "See all of it", () => openOverlay({ mod: "dark-fantasy", kind: "dialog", frame: "none", ...wholeSize(m.ratio), props: { painting: true } }))));
    const CARD = 246;
    const cards = SCENES.map((s) => {
      const mine = memory(s), on = s.id === c.id;
      return v_flex().id(`ch-${s.id}`).w(CARD).rounded(9).border_2().border_color(on ? t.ring : t.border.slice(0, 7) + "60").bg(on ? t.selected : t.input).cursor_pointer().overflow_hidden()
        .hover((x) => x.bg(t.selected)).on_click(() => { if (!on) run("layout.switch", { name: s.layout }); })
        .child(div().relative().w(CARD - 4).h(130).overflow_hidden().rounded_t(7).bg(s.dark).flex().items_center().justify_center()
          .child(image(s.painting).absolute().left(0).top(-10).w(CARD - 4).h((CARD - 4) / mine.ratio))
          .when(on, (el) => el.child(div().absolute().right(8).top(8).px(8).py(2).rounded(6).bg(t.solid).text_size(12.5).font_bold().text_color(t.solid_foreground).child("In use"))))
        .child(v_flex().px(12).py(9).gap(1)
          .child(div().w_full().truncate().font_family(s.font).font_bold().text_size(16.5).text_color(t.foreground).child(s.name))
          .child(div().w_full().truncate().text_size(13).text_color(t.muted).child(s.place)));
    });
    return v_flex().w_full().gap(26)
      .child(h_flex().w_full().gap(24).items_start().child(div().p(4).rounded(11).bg(c.dark).child(div().p(1.5).rounded(9).bg(c.metal).child(hero))).child(side))
      .child(v_flex().w_full().child(this.heading(t, "Characters", SCENES.length)).child(h_flex().w_full().flex_wrap().gap(12).items_start().children(cards)));
  }

  // Look -----------------------------------------------------------------

  // A small drawing of each layout, in the theme's colors (as the welcome draws them).
  preview(t, name) {
    const row = () => div().flex().flex_row();
    const col = () => div().flex().flex_col();
    const term = (bg = t.background, edge = t.border) => div().flex_1().rounded(2).bg(bg).border_1().border_color(edge);
    const line = (w, c = t.dim) => div().h(3).w(w).flex_none().rounded(2).bg(c);
    const lines = (n, c) => col().gap(4).p(5).children([...Array(n)].map((_, i) => line(i % 2 ? 22 : 32, c)));
    const frame = (el) => el.size_full().rounded(6).overflow_hidden().border_1().border_color(t.border).bg(t.surface);
    if (name === "main")
      return frame(row()).bg(t.chrome)
        .child(col().w(36).child(lines(4)))
        .child(col().flex_1().min_w(0).pr(5).pb(6)
          .child(row().h(14).items_end().gap(4).pl(8)
            .child(div().w(24).h(10).rounded_t(3).bg(t.background))
            .child(line(14).self_center()))
          .child(row().flex_1().rounded(3).overflow_hidden().bg(t.background)
            .child(col().flex_1().border_r(1).border_color(t.border).child(lines(2)))
            .child(col().flex_1().child(lines(2)))));
    if (name === "terminals") {
      const card = () => col().flex_1().rounded(4).border_1().border_color("#2c2f34").bg("#17191c").child(row().h(7).px(3).items_center().border_b(1).border_color("#25282c").child(line(14, "#5d6168")));
      return frame(col())
        .bg("#131619")
        .p(4)
        .gap(4)
        .child(row().h(10).gap(3).p(1).rounded(4).bg("#1d1f22").child(div().w(30).rounded(3).bg("#34373c").border_1().border_color("#4a4d53")).child(div().w(30)))
        .child(row().flex_1().gap(4).child(card()).child(card()));
    }
    // A layout of the person's own: a plain frame.
    return frame(col()).child(row().h(11).border_b(1).border_color(t.border)).child(row().flex_1().p(4).child(term()));
  }

  pickerTile(t, selected) {
    return v_flex().gap(4).p(3).rounded(8).border_2()
      .border_color(selected ? t.accent : "#00000000")
      .cursor_pointer()
      .hover((s) => s.bg(t.hover));
  }

  layoutTitle(name) {
    return this.layoutTitles?.[name] || (Object.hasOwn(LOOKS, name) ? LOOKS[name] : name);
  }

  layoutThumbnail(t, name, height) {
    const preview = this.previews[name];
    return div().w_full().h(height).overflow_hidden()
      .child(preview ? image(preview).w_full().h(height).rounded(6).border_1().border_color(t.border) : this.preview(t, name));
  }

  layoutTile(t, name, selected, title) {
    return this.pickerTile(t, selected)
      .id(`st-l-${name}`)
      .role("button")
      .accessibility_label(selected ? `${title}, in use` : title)
      .tooltip(title)
      .on_click((_e, cx) => {
        run("layout.switch", { name });
        cx.notify();
      });
  }

  layoutPicker(t, cx) {
    const current = shared("layout") ?? "main";
    // Shipped looks in the welcome's order, then the person's own; new files show up by themselves.
    const shipped = Object.keys(LOOKS);
    const rank = (n) => (shipped.includes(n) ? shipped.indexOf(n) : shipped.length);
    const names = [...layouts()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    const details = names.includes(current) ? names : [...names, current];
    if (details.join("\n") !== this.previewsOf) this.loadPreviews(details, cx);
    const others = names.filter((name) => name !== current);
    const title = layout()?.title?.trim() || this.layoutTitle(current);
    const options = this.layoutOptionRows(t);
    const active = h_flex().w_full().px(16).py(14).gap(16).items_center().flex_wrap()
      .child(this.layoutTile(t, current, true, title).w(162).max_w_full().child(this.layoutThumbnail(t, current, 86)))
      .child(v_flex().flex_grow(1).flex_basis(125).min_w(0).gap(5)
        .child(h_flex().items_center().flex_wrap().gap(8)
          .child(div().text_size(16.5).font_bold().text_color(t.foreground).child(title))
          .child(div().px(7).py(2).rounded(6).bg(t.hover).text_size(12.5).font_bold().text_color(t.accent).child("In use")))
        .when(!options, (el) => el.child(div().text_size(13.5).text_color(t.muted).child("This layout has no options."))));
    return v_flex().w_full().gap(26)
      .child(this.group(t, "Layout", options ? [active, options] : [active]))
      .when(others.length > 0, (el) => el.child(v_flex().w_full()
        .child(this.heading(t, "Other layouts", others.length))
        .child(h_flex().w_full().flex_wrap().gap(6)
          .children(others.map((name) => {
            const title = this.layoutTitle(name);
            return this.layoutTile(t, name, false, title)
              .w(98)
              .max_w_full()
              .child(this.layoutThumbnail(t, name, 50))
              .child(div().w_full().truncate().text_size(13.5).text_color(t.muted).child(title));
          })))));
  }

  layoutOptionRows(t) {
    const shown = layout();
    const unavailable = {};
    const entries = Object.entries(shown?.options ?? {}).filter(([key, option]) => key !== "animate").filter(([, option]) => option.kind === "switch" || option.kind === "choice");
    if (!entries.length) return null;

    const name = shared("layout");
    const title = shown.title?.trim() || this.layoutTitle(name);
    const active = layoutOptions();
    const change = (key, edit, cx) => this.change((p) => {
      const layouts = p.layouts;
      const previous = layouts && Object.hasOwn(layouts, name) ? layouts[name] : undefined;
      const ensureMap = (object, path) => {
        if (object !== undefined && (!object || typeof object !== "object" || Array.isArray(object)))
          throw new Error(`${path} must be an object`);
      };
      ensureMap(layouts, "layouts");
      ensureMap(previous, `layouts.${name}`);
      const saved = previous && Object.hasOwn(previous, key) ? previous[key] : undefined;
      p.layouts = { ...layouts, [name]: { ...previous, [key]: edit(saved) } };
    }, cx);

    return v_flex()
      .w_full()
      .child(h_flex().px(16).pt(10).gap(8).flex_wrap().items_center()
        .child(div().text_size(13.5).font_bold().text_color(t.muted).child(`${title} options`))
        .child(div().text_size(13.5).text_color(t.muted).child("Only affects this layout.")))
      .child(this.rows(t, entries.map(([key, option]) => {
        const id = `st-opt-${key}`;
        const value = Object.hasOwn(active, key) ? active[key] : option.default;
        const availability = Object.hasOwn(unavailable, key) ? unavailable[key] : null;
        const blocked = availability?.blocked ?? {};
        const missing = [...new Set(Object.values(blocked).flat())].join(", ");
        const description = [option.description, missing && `Requires mod: ${missing}.`].filter(Boolean).join(" ");
        const isSwitch = option.kind === "switch";
        const choose = (value, cx) => change(key, () => isSwitch ? value === "on" : value, cx);
        if (isSwitch && !availability) {
          const control = this.toggle(t, id, value, (_e, cx) => change(key, (saved) => !(typeof saved === "boolean" ? saved : option.default), cx));
          return this.row(t, option.label, description, control);
        }
        const choices = isSwitch ? [{ value: "off", label: "Off" }, { value: "on", label: "On" }] : option.choices;
        const control = this.layoutOptionPicker(t, id, choices, availability ? availability.active : value, choose, blocked);
        return this.row(t, option.label, description, control);
      })));
  }

  layoutOptionPicker(t, id, choices, selected, choose, blocked) {
    return h_flex()
      .max_w(256)
      .flex_wrap()
      .p(2)
      .gap(2)
      .rounded(8)
      .border_1()
      .border_color(t.border)
      .bg(t.background)
      .children(
        choices.map(({ value, label }, index) => {
          const enabled = !Object.hasOwn(blocked, value);
          return div()
            .id(`${id}-${index}`)
            .max_w(240)
            .truncate()
            .tooltip(label)
            .px(12)
            .py(4)
            .rounded(6)
            .text_size(14.5)
            .when(selected === value, (el) => el.bg(t.raised).text_color(t.foreground).border_1().border_color(t.border))
            .when(selected !== value, (el) => el.text_color(enabled ? t.muted : t.dim))
            .when(enabled, (el) => el.cursor_pointer()
              .when(selected !== value, (el) => el.hover((s) => s.text_color(t.foreground)))
              .on_click((_e, cx) => choose(value, cx)))
            .child(label);
        }),
      );
  }

  segmented(t, id, options, current, select) {
    return h_flex()
      .p(2)
      .gap(2)
      .rounded(8)
      .border_1()
      .border_color(t.border)
      .bg(t.background)
      .children(
        options.map(([value, label]) =>
          div()
            .id(`${id}-${label}`)
            .px(12)
            .py(4)
            .rounded(6)
            .text_size(14.5)
            .cursor_pointer()
            .when(current === value, (el) => el.bg(t.raised).text_color(t.foreground).border_1().border_color(t.border))
            .when(current !== value, (el) => el.text_color(t.muted).hover((s) => s.text_color(t.foreground)))
            .on_click((_e, cx) => select(value, cx))
            .child(label),
        ),
      );
  }

  appearancePicker(t) {
    return this.segmented(t, "st-ap", APPEARANCES, this.person.appearance ?? null, (value, cx) =>
      this.change((p) => {
        if (value === null) delete p.appearance;
        else p.appearance = value;
      }, cx),
    );
  }

  themePicker(t, light) {
    const s = settings();
    const current = light ? s.theme_light : s.theme_dark;
    return h_flex()
      .max_w_full()
      .flex_wrap()
      .gap(6)
      .children(
        // A theme named like a layout (themes/win98.json) is that layout's own.
        themes()
          .filter((x) => Boolean(x.light) === light && (x.name === shared("layout") || !layouts().includes(x.name)))
          .map(({ name, colors: c }) => {
          const on = name === current;
          const label = name.replace(/[-_]+/g, " ").replace(/(^|\s)\p{L}/gu, (initial) => initial.toUpperCase());
          const dot = (color) => div().w(6).h(6).rounded(3).bg(color);
          return this.pickerTile(t, on)
            .id(`st-t-${name}`)
            .role("button")
            .accessibility_label(label)
            .aria_selected(on)
            .tooltip(label)
            .w(90)
            .on_click((_e, cx) => {
              run("app.theme", { name });
              cx.notify();
            })
            .child(
              v_flex()
                .h(30)
                .w_full()
                .p(5)
                .justify_end()
                .gap(3)
                .rounded(6)
                .border_1()
                .border_color(t.border)
                .bg(c.background)
                .child(div().h(3).w(36).rounded(2).bg(c.terminal_foreground))
                .child(h_flex().gap(4).child(dot(c.accent)).child(dot(c.ansi1)).child(dot(c.ansi2)).child(dot(c.ansi3)).child(dot(c.ansi5))),
            )
            .child(
              div().w_full().truncate().text_center().text_size(12.5).text_color(on ? t.foreground : t.muted).child(label),
            );
        }),
      );
  }

  // The font in use, written in itself; a click opens the list.
  fontButton(t, which, family, def) {
    const open = this.picking === which;
    const trigger = div()
      .id(`st-f-${which}`)
      .w(200)
      .max_w_full()
      .px(12)
      .py(6)
      .rounded(7)
      .border_1()
      .border_color(open ? t.accent : t.border)
      .bg(t.raised)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => {
        this.picking = open ? null : which;
        this.filter = "";
        this.fontInput.set_value("");
        if (this.picking) this.fontInput.focus();
        else this.handle.focus();
        cx.notify();
      })
      .child(div().font_family(family).text_size(15).text_color(t.foreground).child(family));
    return Popup.new(`st-fp-${which}`, trigger)
      .when(open, (el) => el.content(this.fontList(t, which, def)));
  }

  fontList(t, which, def) {
    const q = this.filter.toLowerCase();
    const matches = fonts().filter((f) => f.toLowerCase().includes(q)).slice(0, 200);
    const choose = (name, cx) => {
      this.change((p) => {
        if (name === null) delete p[which];
        else p[which] = name;
      }, cx);
      this.picking = null;
      this.handle.focus();
      cx.notify();
    };
    const item = (id, label, family, onClick) =>
      div()
        .id(id)
        .px(10)
        .py(5)
        .rounded(6)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click(onClick)
        .child(div().font_family(family).text_size(15).text_color(t.foreground).child(label));
    return v_flex()
      .id(`st-font-list-${which}`)
      .w(360)
      .on_mouse_down_out((_e, cx) => {
        this.picking = null;
        this.handle.focus();
        cx.notify();
      })
      .rounded(8)
      .border_1()
      .border_color(t.border)
      .bg(t.background)
      // Let the child's native scroll run before stopping the page's wheel event.
      .on_scroll_wheel((_e, cx) => cx.stop_propagation())
      .child(
        div()
          .px(12)
          .py(8)
          .border_b(1)
          .border_color(t.border)
          .text_size(14.5)
          .child(Input.new(this.fontInput).h(28).text_color(t.foreground)),
      )
      .child(
        div()
          .id(`st-fl-${which}`)
          .h(200)
          .p(4)
          .overflow_y_scrollbar()
          .when(!q, (el) => el.child(item(`st-fd-${which}`, `Default (${def})`, def, (_e, cx) => choose(null, cx))))
          .children(matches.map((f, i) => item(`st-fi-${which}-${i}`, f, f, (_e, cx) => choose(f, cx)))),
      );
  }

  look(t, cx) {
    const s = settings();
    const size = (d) => (_e, cx) => this.change((q) => { q.font_size = Math.max(8, Math.min(32, (q.font_size ?? s.font_size) + d)); }, cx);
    const step = (key, d, lo, hi) => (_e, cx) => this.change((q) => { q[key] = Math.round(Math.max(lo, Math.min(hi, (q[key] ?? s[key]) + d)) * 100) / 100; }, cx);
    const WEIGHT = [[400, "Regular"], [500, "Medium"], [700, "Bold"]];
    const near = WEIGHT.reduce((a, b) => (Math.abs(b[0] - s.font_weight) < Math.abs(a[0] - s.font_weight) ? b : a))[0];
    const sheet = this.imageOf("sheet"), line = (text, color, weight) => div().text_size(s.font_size).font_weight(weight).text_color(color).child(text);
    const sample = div().id("lk-sample").relative().w_full().h(116).overflow_hidden().rounded_t(9).bg(t.background)
      .when(Boolean(sheet), (el) => el.child(image(sheet).absolute().left(-140).top(-210).w(1100).h(791)))
      .child(v_flex().absolute().left(18).top(14).gap(5).font_family(s.font_family)
        .child(line("❯ A line of text, the way the terminal shows it.", t.foreground, s.font_weight)).child(line("✓ 24 tests passed", t.ansi2, s.font_weight)).child(line("+3 lines · 1 file changed", t.dim, s.font_weight)));
    const more = this.more ? [
      ["terminal_line_height", "Line height", 0.1, 0.8, 2], ["terminal_cell_width", "Letter width", 0.05, 0.8, 2], ["terminal_scroll_speed", "Scroll speed", 0.1, 0.1, 5],
    ].map(([key, title, by, lo, hi]) => this.row(t, title, null, this.stepper(t, `st-${key}`, `${Math.round(s[key] * 100)}%`, step(key, -by, lo, hi), step(key, by, lo, hi)))) : [];
    const own = Boolean(layout()?.ui_font);
    return v_flex().w_full().gap(28)
      .child(this.group(t, "Reading", [
        sample,
        this.row(t, "Text size", "Terminals, files and diffs.", this.stepper(t, "st-font_size", `${Math.round(s.font_size)}`, size(-1), size(1))),
        this.row(t, "Text weight", null, this.segmented(t, "st-weight", WEIGHT, near, (value, cx) => this.change((q) => { q.font_weight = value; q.font_weight_bold = Math.min(900, value + (value === 700 ? 100 : 200)); }, cx))),
        this.row(t, "Window zoom", "Makes everything bigger: panels, icons and text.", h_flex().gap(8).items_center()
          .child(this.stepper(t, "st-zoom", `${Math.round(s.zoom * 100)}%`, () => run("app.zoom_out"), () => run("app.zoom_in"))).child(this.button(t, "st-zoom-reset", "100%", () => run("app.zoom_reset")))),
        this.row(t, "Terminal font", null, this.fontButton(t, "font", s.font_family, DEFAULT_FONT)),
        this.row(t, "Panel font", own ? `${current().name} has lettering of its own.` : null, own ? div().text_size(15.5).font_bold().text_color(t.muted).child(s.ui_font_family) : this.fontButton(t, "ui_font", s.ui_font_family, DEFAULT_UI_FONT)),
        ...more,
        h_flex().id("lk-more").px(18).py(11).cursor_pointer().rounded_b(9).hover((x) => x.bg(t.hover)).on_click((_e, cx) => { this.more = !this.more; cx.notify(); })
          .child(div().text_size(14.5).font_bold().text_color(t.accent).child(this.more ? "Fewer settings" : "More terminal settings")),
      ]))
      .child(this.layoutPicker(t, cx));
  }

  // The picture behind a block of the shown layout.
  imageOf(id) {
    const seek = (n) => n?.id === id ? n : (n?.children ?? []).map(seek).find(Boolean);
    return seek(layout())?.background?.image ?? null;
  }

  keyboard(t) {
    const choices = [
      ["auto", "Automatic (Alt on US keyboards)"],
      ["on", "Alt"],
      ["off", "Types characters"],
      ["left", "Left Option is Alt"],
      ["right", "Right Option is Alt"],
    ];
    const rows = choices.map(([value, label], i) => {
      const on = (this.person.option_as_alt ?? "auto") === value;
      return h_flex()
        .id(`st-option-${value}`)
        .gap(10)
        .min_h(52)
        .px(16)
        .py(12)
        .items_center()
        .when(i === 0, (el) => el.rounded_t(10))
        .when(i === choices.length - 1, (el) => el.rounded_b(10))
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => this.change((p) => { p.option_as_alt = value; }, cx))
        .child(div().text_color(on ? t.accent : t.muted).child(on ? "◉" : "○"))
        .child(div().text_size(15).text_color(t.foreground).child(label));
    });
    return this.group(t, "Option key", rows, "Use Option for terminal shortcuts or to type accents and special characters.");
  }

  // Machines -------------------------------------------------------------

  async loadMachines() {
    if (this.machineLoading) return;
    this.machineLoading = true;
    if (window()?.platform === "windows") {
      try {
        const w = await exec("wsl.exe", ["--list", "--quiet"]);
        if (w.code !== 0) throw new Error(w.stderr || w.stdout || `wsl.exe exited with ${w.code}`);
        this.wslListError = null;
        this.wslDistros = w.stdout
          .split(/\r?\n/)
          .map((s) => s.replace(/\0/g, "").trim())
          .filter((s, i, all) => s && !["docker-desktop", "docker-desktop-data"].includes(s.toLowerCase()) && all.findIndex((d) => d.toLowerCase() === s.toLowerCase()) === i);
      } catch (e) { this.wslListError = `Couldn't list WSL distros: ${String(e)}`; }
    }
    try {
      const r = await hc(["machine", "ls", "--json"]);
      if (r.code !== 0) throw new Error(r.stderr || r.stdout || "Couldn't read machines.");
      const list = JSON.parse(r.stdout).machines;
      if (!Array.isArray(list)) throw new Error("Couldn't read machines.");
      this.machineList = list.filter((m) => !m.temporary);
      this.machineError = null;
    } catch (e) {
      this.machineError = String(e);
    } finally {
      this.machineLoading = false;
    }
  }

  machineAction(machine, action, cx, name) {
    if (this.machineBusy[machine]) return;
    if (action === "rename" && (!name?.trim() || name.trim() === machine)) return;
    this.machineBusy[machine] = action;
    delete this.machineResults[machine];
    this.machineEdit = null;
    this.handle.focus();
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const args = ["machine", action, machine];
        if (action === "rename") args.push(name.trim());
        const r = await hc(args);
        let payload = null;
        try { payload = JSON.parse(r.stdout || r.stderr); } catch {}
        if (r.code !== 0) throw new Error(payload?.error?.message || (r.stderr || r.stdout || "It didn't work.").trim());
        const message = action === "update"
          ? `Updated ${machine}${payload?.version ? ` to hc ${payload.version}` : ""}; its terminals kept running.`
          : action === "rename" ? `Renamed ${machine} to ${name.trim()}.` : `Removed ${machine}; its terminals keep running there.`;
        if (action === "update") this.machineResults[machine] = { message, ok: true };
        else this.machineNotice = message;
      } catch (e) {
        this.machineResults[machine] = { message: String(e), ok: false };
      } finally {
        delete this.machineBusy[machine];
      }
      await this.loadMachines();
      cx.notify();
    });
  }

  olderCore(remote, local) {
    const parse = (v) => /^(\d+)\.(\d+)\.(\d+)(?:-([^+]+))?(?:\+.*)?$/.exec(v ?? "");
    const a = parse(remote), b = parse(local);
    if (!a || !b) return false;
    for (let i = 1; i <= 3; i++) {
      if (+a[i] !== +b[i]) return +a[i] < +b[i];
    }
    if (!a[4] || !b[4]) return Boolean(a[4] && !b[4]);
    const x = a[4].split("."), y = b[4].split(".");
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if (x[i] === y[i]) continue;
      if (x[i] === undefined || y[i] === undefined) return x[i] === undefined;
      const xn = /^\d+$/.test(x[i]), yn = /^\d+$/.test(y[i]);
      return xn && yn ? +x[i] < +y[i] : xn !== yn ? xn : x[i] < y[i];
    }
    return false;
  }

  machineRow(t, m, localVersion) {
    const busy = this.machineBusy[m.name];
    const edit = this.machineEdit?.machine === m.name ? this.machineEdit : null;
    const state = String(m.state ?? "unknown").replace(/[_-]/g, " ");
    const color = ["connected", "online"].includes(m.state) ? t.ansi2 : ["connecting", "reconnecting"].includes(m.state) ? t.working : t.blocked;
    const result = this.machineResults[m.name];
    const controls = h_flex().max_w_full().flex_wrap().gap(6).items_center();
    if (busy) controls.child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900)).child(div().text_size(13.5).text_color(t.muted).child(busy === "update" ? "Updating…" : busy === "rename" ? "Renaming…" : "Removing…"));
    else {
      if (this.olderCore(m.version, localVersion)) controls.child(this.button(t, `st-m-update-${m.name}`, "Update", (_e, cx) => this.machineAction(m.name, "update", cx)));
      for (const [action, label] of [["rename", "Rename"], ["rm", "Remove"]]) {
        controls.child(this.button(t, `st-m-${action}-${m.name}`, label, (_e, cx) => {
          this.machineEdit = { machine: m.name, action, name: m.name };
          if (action === "rename") {
            this.renameInput.set_value(m.name);
            this.renameInput.set_selected_range({ start: 0, end: encodeURIComponent(m.name).replace(/%[0-9A-F]{2}/g, "_").length });
            this.renameFocused = true;
            this.renameInput.focus();
          }
          cx.notify();
        }));
      }
    }
    const row = v_flex().w_full().min_h(52).px(16).py(12).gap(8)
      .child(h_flex().gap(10).items_center().flex_wrap()
        .child(div().w(7).h(7).flex_none().rounded(4).bg(color))
        .child(v_flex().flex_grow(1).flex_basis(130).min_w(0).gap(3)
          .child(div().text_size(15).text_color(t.foreground).child(m.name))
          .child(div().text_size(13.5).line_height("20px").text_color(t.muted).child(`${m.target ?? ""} · ${state} · ${m.version ? `hc ${m.version}` : "hc version unknown"}`)))
        .when(m.keeps_running_after_logout === false, el => el.child(div().id(`st-m-logout-${m.name}`)
          .text_color(t.blocked).cursor_pointer().tooltip("Agents stop when you disconnect. Click for the fix.")
          .on_click(() => run("mod.open", { name: "machine-add" })).child("⚠")))
        .child(controls.flex_none()));
    if (m.state === "needs_login") {
      const command = `hc machine login ${m.name}`;
      row.child(v_flex().gap(5)
        .child(div().text_size(14).text_color(t.blocked).child("needs a login: run"))
        .child(h_flex().gap(8).items_center()
          .child(div().flex_1().min_w(0).text_size(14).text_color(t.foreground).child(command))
          .child(this.button(t, `st-m-login-copy-${m.name}`, this.copiedLogin === command ? "Copied" : "Copy", (_e, cx) => {
            cx.write_to_clipboard(command);
            this.copiedLogin = command;
            cx.notify();
          }))));
    }
    if (busy === "update") row.child(div().text_size(14).text_color(t.dim).child("Copying this computer's herdr-core. Its terminals keep running."));
    if (edit && !busy) {
      const cancel = this.button(t, `st-m-cancel-${m.name}`, "Cancel", (_e, cx) => { this.machineEdit = null; this.handle.focus(); cx.notify(); });
      if (edit.action === "rm") row.child(v_flex().gap(8)
        .child(div().text_size(14).text_color(t.muted).child(`Remove ${m.name}? Its terminals keep running there.`))
        .child(h_flex().gap(6).child(cancel).child(this.button(t, `st-m-confirm-${m.name}`, "Remove machine", (_e, cx) => this.machineAction(m.name, "rm", cx)))));
      else row.child(v_flex().gap(6)
        .child(div().text_size(13.5).text_color(t.dim).child("New name (addresses using the old name stop working)"))
        .child(h_flex().gap(6).items_center()
          .child(Input.new(this.renameInput).flex_1().min_w(0).h(32).px(10).rounded(7).border_1().border_color(this.renameFocused ? t.accent : t.input).bg(t.background).text_size(14.5).text_color(t.foreground))
          .child(cancel).child(this.button(t, `st-m-save-${m.name}`, "Save", (_e, cx) => this.machineAction(m.name, "rename", cx, edit.name)))));
    }
    if (result) row.child(div().text_size(14).text_color(result.ok ? t.ansi2 : t.blocked).child(result.message));
    return row;
  }

  selectWsl(value, cx) {
    const now = this.person.wsl ?? null;
    this.picking = null;
    this.handle.focus();
    if (now === value) {
      cx.notify();
      return;
    }
    // Saved at once: the next start applies it, and Setup installs hc or offers a retry there.
    this.change((p) => {
      if (value === null) delete p.wsl;
      else p.wsl = value;
    }, cx);
  }

  wslButton(t) {
    const open = this.picking === "wsl";
    const label = this.person.wsl ? `${this.person.wsl} (WSL)` : "Windows";
    const trigger = h_flex()
      .id("st-wsl-button")
      .min_w(140)
      .px(12)
      .py(5)
      .gap(8)
      .items_center()
      .justify_between()
      .rounded(7)
      .border_1()
      .border_color(open ? t.accent : t.border)
      .bg(t.raised)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .child(div().text_size(14.5).text_color(t.foreground).child(label))
      .child(svg("mods/workspace-chrome/chevron-down.svg").size(12).text_color(t.muted));
    trigger.on_click((_e, cx) => {
      this.picking = open ? null : "wsl";
      if (open) this.handle.focus();
      cx.notify();
    });
    return Popup.new("st-wsl-popover", trigger)
      .when(open, (el) => el.content(this.wslList(t)));
  }

  wslList(t) {
    const now = this.person.wsl ?? null;
    const distros = [...this.wslDistros];
    if (now && !distros.includes(now)) distros.unshift(now);
    const choices = [[null, "Windows"], ...distros.map((d) => [d, `${d} (WSL)`])];
    return v_flex()
      .id("st-wsl-list")
      .min_w(140)
      .mt(4)
      .p(4)
      .rounded(8)
      .border_1()
      .border_color(t.border)
      .bg(t.popover)
      .shadow_md()
      .children(
        choices.map(([value, label]) => {
          const on = now === value;
          return h_flex()
            .id(`st-wsl-${value ?? "windows"}`)
            .px(10)
            .py(6)
            .gap(12)
            .items_center()
            .justify_between()
            .rounded(6)
            .cursor_pointer()
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => this.selectWsl(value, cx))
            .child(div().text_size(14.5).text_color(on ? t.foreground : t.muted).child(label))
            .when(on, (el) => el.child(svg("mods/workspace-chrome/check.svg").size(12).text_color(t.accent)));
        }),
      );
  }

  machines(t) {
    const version = updates().core.version;
    const activeWsl = settings()?.wsl ?? null;
    const selectedWsl = this.person.wsl ?? null;
    const hasWsl = window()?.platform === "windows" && (this.wslDistros.length > 0 || Boolean(selectedWsl) || Boolean(activeWsl));
    const connected = Boolean(version);
    const pendingRestart = hasWsl && selectedWsl !== activeWsl;
    const localAbout = `${activeWsl ? `WSL (${activeWsl}) · ` : ""}${connected || !hasWsl ? "Connected · " : ""}${version ? `hc ${version}` : "hc version unknown"}${pendingRestart ? ` · Restart to switch to ${selectedWsl ?? "Windows"}` : ""}`;
    const restartBtn = div()
      .id("st-wsl-restart")
      .px(12)
      .py(5)
      .rounded(7)
      .cursor_pointer()
      .bg(t.accent)
      .text_color(t.accent_foreground)
      .text_size(14.5)
      .font_bold()
      .hover((s) => s.opacity(0.9))
      .on_click(() => run("app.restart"))
      .child("Restart");
    const statusDot = div().w(7).h(7).rounded(4).bg(t.ansi2);
    const localControl = hasWsl
      ? h_flex()
          .gap(8)
          .items_center()
          .child(this.wslButton(t))
          .when(pendingRestart, (el) => el.child(restartBtn))
          .when(connected, (el) => el.child(statusDot))
      : statusDot;
    const rows = [
      this.row(t, "This computer", localAbout, localControl).id("st-local-machine"),
      ...(hasWsl && this.wslListError ? [this.row(t, "WSL", this.wslListError, div())] : []),
      ...(this.machineList ?? []).map((m) => this.machineRow(t, m, version)),
    ];
    const footer = v_flex().w_full().min_h(52).px(16).py(12).gap(8).justify_center()
      .when(this.machineList === null && !this.machineError, (el) => el.child(h_flex().gap(8).items_center().child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900)).child(div().text_size(13.5).text_color(t.muted).child("Reading machines…"))))
      .when(this.machineList?.length === 0, (el) => el.child(div().text_size(13.5).text_color(t.muted).child("No other machines yet.")))
      .when(Boolean(this.machineError), (el) => el.child(div().text_size(13.5).text_color(t.blocked).child(this.machineError)))
      .when(Boolean(this.machineNotice), (el) => el.child(div().text_size(13.5).text_color(t.ansi2).child(this.machineNotice)))
      .child(h_flex().child(this.button(t, "st-m-add", "Add a machine", () => run("mod.open", { name: "machine-add" }))));
    return this.group(t, "Machines", [...rows, footer], "Your computers, reached over ssh. Their terminals keep running when you disconnect.");
  }

  // Alerts ---------------------------------------------------------------

  alerts(t) {
    const sounds = this.person.sounds ?? {}, on = sounds.enabled !== false;
    const file = (f) => (f ? f.split(/[\\/]/).pop() : "Herdr's sound");
    const show = (title, body, level) => () => notify({ title, body, level, timeout: 6000 });
    return v_flex().w_full().gap(28)
      .child(this.group(t, "How alerts look", [
        this.row(t, "An agent needs you", "The painting also turns red until you answer.", this.button(t, "al-need", "Show one", show("Claude Code needs you", "May I delete the old folder?", "warning"))),
        this.row(t, "An agent finished", "Its rune lights up green.", this.button(t, "al-done", "Show one", show("Claude Code finished", "All tests passed.", "success"))),
        this.row(t, "Something went wrong", null, this.button(t, "al-err", "Show one", show("Couldn't save", "The file changed while you were editing.", "error"))),
      ], "Clicking an alert takes you straight to the agent."))
      .child(this.group(t, "Sounds", [
        this.row(t, "Play sounds", "When an agent needs you or finishes while you look at something else.", this.toggle(t, "st-sounds", on, (_e, cx) => this.change((p) => { p.sounds = { ...(p.sounds ?? {}), enabled: !on }; }, cx))),
        this.row(t, "Needs you", file(sounds.blocked), this.button(t, "st-play-blocked", "Play", () => playSound("blocked"))),
        this.row(t, "Finished", file(sounds.done), this.button(t, "st-play-done", "Play", () => playSound("done"))),
      ]));
  }

  // Updates --------------------------------------------------------------

  updates(t) {
    const u = updates();
    const a = u.app;
    const c = u.core;
    const checks = !u.off_because && u.checks !== false;
    const at = (secs) => {
      const d = new Date(secs * 1000);
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    };
    const asked = this.asked && Date.now() - this.asked < 3000;
    const current = !a.ready && !a.available && !c.ready;
    const result = u.checking ? null : u.checked
      ? `${current ? `${asked ? "✓ " : ""}Up to date. ` : ""}Checked at ${at(u.checked)}.`
      : u.check_failed
        ? "No successful check. Check your connection and try again."
        : u.mode === "off" ? "Automatic checks are off." : "Checks for updates every hour.";
    const check = u.checking
      ? div().px(12).py(5).text_size(14.5).text_color(t.dim).child("Checking…")
      : this.button(t, "st-check-updates", "Check now", (_e, cx) => {
          this.asked = Date.now();
          run("app.check_updates");
          cx.notify();
        });
    const primary = (id, label, f) =>
      div().id(id).px(12).py(5).rounded(7).cursor_pointer().bg(t.accent).text_color(t.accent_foreground).text_size(14.5).font_bold().hover((s) => s.opacity(0.9)).on_click(f).child(label);
    const disabled = "Updates are turned off by HERDR_APP_NO_UPDATE.";
    const ready = !u.off_because && a.updates && a.ready;
    const staged = !ready ? null : u.mode === "auto"
      ? `${ready} is ready. It installs when you quit or restart.`
      : `${ready} is ready. Restart to install it.`;
    let app;
    if (u.off_because) {
      app = [disabled, null];
    } else if (!a.updates) {
      app = ["This build updates with git.", null];
    } else if (a.downloading) {
      app = [a.available ? `Downloading ${a.available}…` : "Downloading…", null];
    } else if (a.available || a.error) {
      app = [
        a.error ? `Download failed. ${a.error}` : `${a.available} is available.`,
        a.available ? primary("st-app-download", a.error ? "Try again" : "Download", () => run("app.download_update")) : null,
      ];
    } else {
      app = [null, null];
    }
    const core = u.off_because
      ? ["In-app core updates are off.", null]
      : c.managed
        ? [`Managed by ${c.managed}.${c.ready ? ` ${c.ready} is available.` : ""}`, null]
        : c.updating
          ? ["Updating… your terminals keep running.", null]
          : c.error
            ? [`The update failed: ${c.error}`, primary("st-core-retry", "Try again", () => run("app.update_core"))]
            : c.ready
              ? [`${c.ready} is available. Your terminals keep running through the update.`, primary("st-core-update", "Update herdr-core", () => run("app.update_core"))]
              : checks
                ? [null, null]
                : ["This build does not check for new core releases.", null];

    const descriptions = {
      auto: "Checks hourly and installs downloaded updates when you quit or restart.",
      notify: "Checks hourly. You choose when to download and restart.",
      off: "Checks only when you choose Check now.",
    };
    return v_flex().w_full().gap(26)
      .when(checks, (el) => el.child(this.group(t, "Update mode", [
        this.row(t, "App updates", descriptions[u.mode], this.segmented(t, "st-updates", [
          ["auto", "Automatic"], ["notify", "Notify only"], ["off", "Off"],
        ], u.mode, (value, cx) => this.change((p) => {
          if (value === "auto") delete p.updates;
          else p.updates = value;
        }, cx))),
        this.row(t, "Check for updates", result, check),
      ])))
      .child(this.group(t, "Herdr", [
        this.row(t, `Herdr ${a.version}`, [app[0], staged].filter(Boolean).join(" "), h_flex().max_w_full().flex_wrap().gap(8)
          .child(this.button(t, "st-whats-new", "What's new", () => { closeOverlay(props()?.overlay); run("app.whats_new"); }))
          .when(Boolean(app[1]), (el) => el.child(app[1]))
          .when(Boolean(ready), (el) => el.child(primary("st-app-update", "Restart to update", () => run("app.update"))))),
      ]))
      .child(this.group(t, "herdr-core", [
        this.row(t, `herdr-core ${c.version ?? ""}`, core[0], core[1] ?? div()),
      ]));
  }


  // Privacy --------------------------------------------------------------

  // A report as it goes out, one line per line of JSON.
  report(t, id, title, about, report) {
    const lines = JSON.stringify(report, null, 2).split("\n");
    return v_flex()
      .w_full()
      .px(16)
      .py(12)
      .gap(4)
      .child(div().text_size(15).text_color(t.foreground).child(title))
      .when(Boolean(about), (el) => el.child(div().text_size(13.5).line_height("20px").text_color(t.muted).child(about)))
      .child(
        v_flex()
          .id(id)
          .mt(4)
          .w_full()
          .min_w(0)
          .p(10)
          .rounded(8)
          .border_1()
          .border_color(t.border)
          .bg(t.background)
          .children(lines.map((l) => div().font_family(DEFAULT_FONT).text_size(13.5).line_height("20px").text_color(t.muted).child(l || " "))),
      );
  }

  privacy(t) {
    const s = telemetry();
    const on = s ? s.setting : this.person.telemetry !== false;
    const at = (secs) => new Date(secs * 1000).toLocaleString();
    const why = s?.off_because ? `Off for now: ${s.off_because} is set where Herdr started.` : null;
    const rows = [
      this.row(
          t,
          "Share anonymous usage data",
          why ?? "Once a day: which agents and features you use, how many spaces and tabs, your system and Herdr's version. Never what's in your terminals, never names of files, folders or projects.",
          this.toggle(t, "st-telemetry", on, (_e, cx) =>
            this.change((p) => {
              if (on) p.telemetry = false;
              else delete p.telemetry;
            }, cx),
          ),
      ),
      this.row(
          t,
          "What we send",
          s && !s.sends ? "This build never sends: it's built from source. You can still see what a release would send." : "Exactly what leaves your computer, word for word.",
          this.button(t, "st-telemetry-show", this.showData ? "Hide" : "Show", (_e, cx) => {
            this.showData = !this.showData;
            cx.notify();
          }),
      ),
    ];
    if (!this.showData) return this.group(t, "Usage data", rows);
    if (!s?.enabled) return this.group(t, "Usage data", rows, "Nothing is collected or sent while it's off.");
    rows.push(...s.queued.map((r, i) => this.report(t, `st-tq-${i}`, `Waiting to send: ${r.day}`, "Sent as is, soon.", r)));
    if (s.draft) rows.push(this.report(t, "st-td", "Today so far", "A draft: it changes until the day ends (UTC), then goes out once.", s.draft));
    if (s.last_sent) rows.push(this.report(t, "st-tl", `Last sent: ${s.last_sent.report.day}`, `Sent ${at(s.last_sent.at)}.`, s.last_sent.report));
    return this.group(t, "Usage data", rows);
  }

  // ----------------------------------------------------------------------

  render(cx) {
    const t = theme(), u = updates(), c = current(), section = SECTIONS.find((s) => s.id === this.section) ?? SECTIONS[0];
    const waiting = Boolean(u.app.ready || (u.app.available && !(u.mode === "auto" && u.app.downloading)) || (u.core.ready && !u.core.managed));
    const bricks = this.imageOf("work"),  // the runes burn on the sidebar's stone: plain bricks behind the menu
       saved = this.savedAt && Date.now() - this.savedAt < 60000;
    const go = (id) => (_e, cx) => {
      this.section = id; this.picking = null; this.machineEdit = null; this.handle.focus();
      if (id === "machines") cx.spawn(async (cx) => { await this.loadMachines(); cx.notify(); });
      cx.notify();
    };
    const nav = v_flex().absolute().inset_0().px(10).py(16).gap(3)
      .child(div().px(10).pb(12).text_size(22).font_bold().text_color(t.foreground).child("Settings"))
      .children(SECTIONS.map((s) => {
        const on = s.id === section.id;
        return h_flex().id(`st-s-${s.id}`).gap(11).px(10).h(40).items_center().rounded(8).cursor_pointer().when(on, (el) => el.bg(t.selected)).hover((x) => x.bg(t.selected)).on_click(go(s.id))
          .child(image(`mods/dark-fantasy/icons/${c.icons}/${s.icon}.svg`).size(21).flex_none())
          .child(div().flex_1().text_size(16).font_bold().text_color(t.foreground).child(s.title))
          .when(s.id === "updates" && waiting, (el) => el.child(div().size(8).rounded(4).bg(t.accent)));
      }))
      .child(div().flex_1())
      .child(this.button(t, "st-stock", "Stock settings", () => { closeOverlay(props()?.overlay); run("app.settings"); }).tooltip("Herdr's own settings screen"))
      .child(this.button(t, "st-feedback", "Send feedback", () => { closeOverlay(props()?.overlay); run("app.feedback"); }));
    const body = section.id === "character" ? this.character(t, cx) : section.id === "look" ? this.look(t, cx) : section.id === "machines" ? this.machines(t)
      : section.id === "alerts" ? this.alerts(t) : section.id === "privacy" ? this.privacy(t) : this.updates(t);
    return div().id("settings").track_focus(this.handle).size_full().p(5).rounded(13).bg(c.dark)
      .when(Boolean(this.picking), (el) => el.on_action("overlay.close", (_e, cx) => { this.picking = null; this.handle.focus(); cx.stop_propagation(); cx.notify(); }))
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        if (this.machineEdit) this.machineEdit = null;
        else if (this.picking) this.picking = null;
        else return this.close();
        this.handle.focus(); cx.stop_propagation(); cx.notify();
      })
      .child(div().size_full().p(1.5).rounded(9).bg(c.metal)
        .child(h_flex().size_full().rounded(8).overflow_hidden().bg(t.popover).items_stretch()
          .child(div().relative().w(218).h_full().flex_none().overflow_hidden().bg(t.chrome).border_r(1).border_color(t.border)
            .when(Boolean(bricks), (el) => el.child(image(bricks).absolute().left(-420).top(-90).w(1268).h(960)))
            .child(nav))
          .child(v_flex().flex_1().min_w(0).h_full()
            .child(h_flex().flex_none().px(28).pt(18).pb(14).items_center().gap(14).border_b(1).border_color(t.border.slice(0, 7) + "80")
              .child(v_flex().flex_1().min_w(0).child(div().text_size(24).font_bold().text_color(t.foreground).child(section.title)).child(div().text_size(14.5).text_color(t.muted).child(section.about)))
              .when(Boolean(saved), (el) => el.child(div().text_size(14).font_bold().text_color(t.done).child("✓ Saved")))
              .child(div().id("st-close").size(30).rounded(7).flex().items_center().justify_center().text_size(20).font_bold().text_color(t.dim).cursor_pointer().hover((x) => x.bg(t.hover).text_color(t.foreground)).tooltip("Close (Esc)").on_click(() => this.close()).child("×")))
            .child(div().relative().flex_1().min_h(0).w_full()
              .child(div().id(`st-body-${section.id}`).size_full().overflow_y_scroll().child(div().px(28).py(20).child(body)))
              .child(Scrollbar.vertical(`st-body-${section.id}`).mode("always").absolute().inset_0())))));
  }
}
