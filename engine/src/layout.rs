//! Auto layout in world-space scene trees. Layout 0.1 retains its original rules
//! unless an enhanced property is used. Both paths share indexed subtree shifts.
use crate::model::*;
use serde_json::Value as V;
use std::collections::HashMap;

pub fn applied(n: &Node) -> bool {
    n.container() && matches!(n.s("layout"), "h" | "v")
}
pub fn flag(n: &Node, key: &str) -> bool {
    n.style.get(key).and_then(V::as_bool) == Some(true)
}

fn geom(n: &Node, origin: Box2, angle: f64) -> Box2 {
    let (x, y) = rotate(n.b.cx() - origin.cx(), n.b.cy() - origin.cy(), -angle);
    let mut b = n.b.rotated(n.angle - angle);
    b.x = x + (origin.w - b.w) * 0.5;
    b.y = y + (origin.h - b.h) * 0.5;
    b
}
fn shift(nodes: &mut [Node], x: f64, y: f64) {
    if x.abs() < 0.00001 && y.abs() < 0.00001 {
        return;
    }
    for n in nodes {
        n.b.x = rr(n.b.x + x);
        n.b.y = rr(n.b.y + y);
    }
}

#[derive(Clone, Copy)]
struct Item {
    i: usize,
    b: Box2,
    main: f64,
    cross: f64,
}
#[derive(Default)]
struct Line {
    items: Vec<Item>,
    main: f64,
    cross: f64,
}
impl Line {
    fn add(&mut self, item: Item, gap: f64) {
        if !self.items.is_empty() {
            self.main += gap;
        }
        self.main += item.main;
        self.cross = self.cross.max(item.cross);
        self.items.push(item)
    }
}

fn offset(mode: &str, free: f64) -> f64 {
    match mode {
        "center" => free.max(0.) * 0.5,
        "end" => free.max(0.),
        _ => 0.,
    }
}

fn layout_new(p: &mut Page, i: usize, children: &[usize], ends: &[usize]) {
    let n = &p.nodes[i];
    let h = n.s("layout") == "h";
    let group = n.kind == "group";
    let (hug_w, hug_h) = (group || flag(n, "hugW"), group || flag(n, "hugH"));
    let hug_main = if h { hug_w } else { hug_h };
    let hug_cross = if h { hug_h } else { hug_w };
    let old = n.b;
    let angle = n.angle;
    let pad = n.n("pad", 0.);
    let [l, t, r, b] = ["padL", "padT", "padR", "padB"].map(|k| n.n(k, pad));
    let (pm, qm, pc, qc) = if h { (l, r, t, b) } else { (t, b, l, r) };
    let gap = n.n("gap", 12.);
    let line_gap = n.n("lineGap", gap);
    let align = n.s("layoutAlign").to_owned();
    let justify = n.s("justify").to_owned();
    let reverse = flag(n, "reverse");
    let wrap = flag(n, "layoutWrap") && !hug_main;
    let mut items: Vec<_> = children
        .iter()
        .copied()
        .filter_map(|a| {
            let c = &p.nodes[a];
            if c.hidden || flag(c, "layoutFree") {
                return None;
            }
            let b = geom(c, old, angle);
            let (main, cross) = if h { (b.w, b.h) } else { (b.h, b.w) };
            Some(Item {
                i: a,
                b,
                main,
                cross,
            })
        })
        .collect();
    if items.is_empty() {
        return;
    }
    if reverse {
        items.reverse();
    }
    let main_size = if h { old.w } else { old.h };
    let cross_size = if h { old.h } else { old.w };
    let line_limit = (main_size - pm - qm).max(0.);
    let mut lines = Vec::new();
    let mut line = Line::default();
    for item in items {
        if wrap && !line.items.is_empty() && line.main + gap + item.main > line_limit + 0.0005 {
            lines.push(std::mem::take(&mut line));
        }
        line.add(item, gap);
    }
    lines.push(line);
    let max_main = lines.iter().map(|l| l.main).fold(0., f64::max);
    let total_cross = lines.iter().map(|l| l.cross).sum::<f64>()
        + line_gap * (lines.len().saturating_sub(1) as f64);
    let main_size = if hug_main {
        pm + max_main + qm
    } else {
        main_size
    };
    let cross_size = if hug_cross {
        pc + total_cross + qc
    } else {
        cross_size
    };
    let room_main = (main_size - pm - qm).max(0.);
    let room_cross = (cross_size - pc - qc).max(0.);
    let one_line = lines.len() == 1;
    let mut cross_pos = pc;
    for line in lines {
        let free_main = room_main - line.main;
        // Keep the requested gap on overflow; space-between distributes surplus only.
        let actual_gap = if justify == "between" && line.items.len() > 1 {
            gap + free_main.max(0.) / (line.items.len() - 1) as f64
        } else {
            gap
        };
        let cross_extent = if one_line { room_cross } else { line.cross };
        let mut main_pos = pm + offset(&justify, free_main);
        for item in line.items {
            let aligned = cross_pos + offset(&align, cross_extent - item.cross);
            let (dx, dy) = if h {
                (main_pos - item.b.x, aligned - item.b.y)
            } else {
                (aligned - item.b.x, main_pos - item.b.y)
            };
            let (dx, dy) = rotate(dx, dy, angle);
            shift(&mut p.nodes[item.i..ends[item.i]], dx, dy);
            main_pos += item.main + actual_gap;
        }
        cross_pos += line.cross + line_gap;
    }
    let (w, h) = if h {
        (main_size, cross_size)
    } else {
        (cross_size, main_size)
    };
    let (w, h) = (rr(w.clamp(0.1, 1e5)), rr(h.clamp(0.1, 1e5)));
    // Resize around the pre-layout top left rather than the centre; important
    // when editing a rotated stack, where "left" belongs to the stack axes.
    let (dx, dy) = rotate((w - old.w) * 0.5, (h - old.h) * 0.5, angle);
    p.nodes[i].b = Box2 {
        x: rr(old.cx() + dx - w * 0.5),
        y: rr(old.cy() + dy - h * 0.5),
        w,
        h,
    };
}
pub fn reflow(p: &mut Page) {
    let count = p.nodes.len();
    if count < 2 {
        return;
    }
    let by_id: HashMap<_, _> = p.nodes.iter().enumerate().map(|(i, n)| (n.id, i)).collect();
    let mut kids = vec![Vec::new(); count];
    let mut ends = (1..=count).collect::<Vec<_>>();
    for (i, n) in p.nodes.iter().enumerate() {
        if let Some(&par) = by_id.get(&n.parent) {
            if par < i {
                kids[par].push(i);
            }
        }
    }
    for i in (0..count).rev() {
        let children = &kids[i];
        let n = &p.nodes[i];
        ends[i] = children.last().map(|&c| ends[c]).unwrap_or(i + 1);
        if children.is_empty() || !n.container() {
            continue;
        }
        let active = applied(n);
        if active
            && ([
                "padL",
                "padT",
                "padR",
                "padB",
                "layoutAlign",
                "justify",
                "layoutWrap",
                "lineGap",
                "hugW",
                "hugH",
            ]
            .iter()
            .any(|k| n.style.contains_key(*k))
                || children.iter().any(|&j| flag(&p.nodes[j], "layoutFree")))
        {
            layout_new(p, i, children, &ends);
            continue;
        }
        // Legacy positions, hidden-child group bounds, and draw order.
        let pad = if active { n.n("pad", 0.) } else { 0. };
        let group = n.kind == "group";
        if active {
            let gap = n.n("gap", 12.);
            let h = n.s("layout") == "h";
            let reverse = flag(n, "reverse");
            let x = n.b.x + pad;
            let y = n.b.y + pad;
            let mut k = 0.;
            for j in 0..children.len() {
                let child = children[if reverse { children.len() - 1 - j } else { j }];
                if p.nodes[child].hidden {
                    continue;
                }
                let b = p.nodes[child].bounds();
                shift(
                    &mut p.nodes[child..ends[child]],
                    x - b.x + if h { k } else { 0. },
                    y - b.y + if h { 0. } else { k },
                );
                k += (if h { b.w } else { b.h }) + gap;
            }
        }
        if group {
            if let Some(b) = children
                .iter()
                .map(|&j| p.nodes[j].bounds())
                .reduce(Box2::join)
            {
                p.nodes[i].b = Box2 {
                    x: b.x - pad,
                    y: b.y - pad,
                    w: b.w + 2. * pad,
                    h: b.h + 2. * pad,
                };
            }
        }
    }
}
