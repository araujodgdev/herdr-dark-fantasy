// Notifications in the character's own colours: portrait, what happened, and what a click does.
import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, run, theme } from "herdr";
import { current, memory } from "./scenes.js";

const TONE = { error: "blocked", warning: "working", success: "done", info: "accent" };

export default class Toast extends View {
  render() {
    const t = theme(), p = props() ?? {}, c = current(), tone = t[TONE[p.level] ?? "accent"];
    const login = /^([a-z0-9][a-z0-9_.-]{0,31}) needs login; run hc machine login \1$/.exec(p.body ?? "");
    const command = login ? `hc machine login ${login[1]}` : null;
    const text = (value) => p.fitHeight ? div().child(value) : div().truncate().child(String(value).split("\n", 1)[0]);
    const urgent = p.level === "error" || p.level === "warning";
    const portrait = memory(c).painted ? image(c.face).size(48) : image(`mods/dark-fantasy/icons/${c.icons}/claude.svg`).size(36);
    return h_flex().id("toast")
      .when(p.fitHeight, (el) => el.w_full().min_h(70).flex_none())
      .when(!p.fitHeight, (el) => el.size_full())
      .bg(t.popover).cursor_pointer().hover((s) => s.bg(t.surface)).items_stretch()
      .when(Boolean(p.action?.name), (el) => el.tooltip("Click to go to the agent"))
      .on_click(() => { if (p.action?.name) run(p.action.name, p.action.args ?? {}); closeOverlay(p.overlay); })
      .child(div().w(5).flex_none().bg(tone))
      .child(h_flex().flex_1().min_w(0).pl(12).pr(10).py(8).gap(12).items_center()
        .child(div().id("toast-face").relative().size(48).flex_none().flex().items_center().justify_center().child(portrait)
          .child(div().absolute().right(0).bottom(0).size(13).rounded(7).bg(t.popover).flex().items_center().justify_center()
            .child(urgent ? div().size(9).rounded(5).bg(tone).loop("opacity", { from: 0.35, to: 1, period: 1100 }) : div().size(9).rounded(5).bg(tone))))
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(text(login ? `${login[1]} needs a login: run` : p.title ?? "").font_bold().text_size(15).text_color(t.foreground))
          .when(!login && Boolean(p.body), (el) => el.child(text(p.body).text_size(13.5).text_color(t.muted)))
          .when(Boolean(login), (el) => el.child(h_flex().gap(8).items_center()
            .child(div().flex_1().min_w(0).truncate().tooltip(command).text_size(13).text_color(t.muted).child(command))
            .child(div().id("toast-login-copy").flex_none().px(7).py(3).rounded(5).bg(t.raised).text_size(13).font_bold().text_color(t.foreground).cursor_pointer().hover((s) => s.bg(t.hover))
              .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(command); this.copied = true; cx.notify(); }).child(this.copied ? "Copied" : "Copy")))))
        .child(div().id("toast-close").flex_none().size(22).rounded(6).flex().items_center().justify_center().text_size(15).font_bold().text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground))
          .tooltip("Dismiss").on_click((_e, cx) => { cx.stop_propagation(); closeOverlay(p.overlay); }).child("×")));
  }
}
