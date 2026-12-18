//! Mutating actions, including all transform previews, go through this engine.
//! A gesture always refers to its starting snapshot; commit is one history step.
use crate::{color_style, layout, model::*};
use serde_json::{json, Value as V};
use std::collections::{HashMap, HashSet, VecDeque};
#[derive(Default, Clone, PartialEq)]
pub struct Scene {
    pub doc: Doc,
    pub selection: Vec<Id>,
}
impl Scene {
    pub fn page(&self) -> &Page {
        self.doc.page()
    }
    pub fn edit(&mut self) -> &mut Page {
        self.doc.edit()
    }
    pub fn selected(&self) -> Vec<Id> {
        self.page().effective(&self.selection)
    }
    pub fn unlocked(&self) -> Vec<Id> {
        let blocked = self.page().unavailable(false);
        self.selected()
            .into_iter()
            .filter(|i| !blocked.contains(i))
            .collect()
    }
    fn new_id(&self) -> Id {
        self.page().nodes.iter().map(|a| a.id).max().unwrap_or(0) + 1
    }
    fn insert(&mut self, v: &V, dx: f64, dy: f64, par: Option<Id>) -> R<()> {
        let a: Vec<Node> =
            serde_json::from_value(v.clone()).map_err(|_| "Повреждённое описание слоя")?;
        if a.is_empty() {
            return Ok(());
        }
        if a.len() + self.page().nodes.len() > LIMIT {
            return Err("Слишком много слоёв");
        }
        let start = self.new_id();
        let mapping: HashMap<Id, Id> = a
            .iter()
            .enumerate()
            .filter(|(_, n)| n.id != 0)
            .map(|(i, n)| (n.id, start + i as u32))
            .collect();
        let paint = self.doc.color_styles.clone();
        let paint = color_style::colors(&paint);
        let mut roots = vec![];
        let blocked = self.page().unavailable(false);
        for (i, mut n) in a.into_iter().enumerate() {
            // Clipboard IDs are page-local. Never silently link into a destination project.
            crate::symbol::flatten(&mut n);
            n.id = start + i as u32;
            if let Some(parent) = mapping.get(&n.parent) {
                n.parent = *parent
            } else {
                roots.push(n.id);
                n.parent = par.unwrap_or(n.parent);
                if n.parent != 0
                    && (!self.page().node(n.parent).is_some_and(|p| p.container())
                        || blocked.contains(&n.parent))
                {
                    n.parent = 0
                }
            }
            if let Some(dst) = n.style.get("dst") {
                let d = id(dst);
                if let Some(target) = mapping.get(&d) {
                    n.style.insert("dst".into(), json!(target));
                }
            }
            n.b.x += dx;
            n.b.y += dy;
            n.sanitize()?;
            color_style::apply_values(&mut n, &paint);
            self.edit().nodes.push(n)
        }
        self.edit().reorder()?;
        self.selection = roots;
        Ok(())
    }
    fn transform(&mut self, roots: &[Id], v: &V) -> R<()> {
        let Some(b) = self.page().bounds(roots) else {
            return Ok(());
        };
        let one = if roots.len() == 1 {
            self.page().node(roots[0]).cloned()
        } else {
            None
        };
        let direct = one.as_ref().is_some_and(|n| n.kind != "group");
        let source = if direct { one.as_ref().unwrap().b } else { b };
        let target = Box2::rect(v, source);
        let rotation = if let Some(a) = v["angle"].as_f64() {
            a - one.as_ref().map_or(0., |n| n.angle)
        } else {
            num(&v["turn"], 0.)
        };
        let (sx, sy) = (target.w / source.w, target.h / source.h);
        let all = self.page().family(roots);
        let scalar = (sx * sy).sqrt();
        let frame = one.as_ref().is_some_and(|n| n.kind == "frame");
        let keep_size = frame && !positive(&v["scale"]) && (sx != 1. || sy != 1.);
        for node in &mut self.edit().nodes {
            if !all.contains(&node.id) {
                continue;
            }
            let is_root = roots.contains(&node.id);
            let q = node.b;
            let mut new = q;
            if keep_size && !is_root {
                new.x += target.x - source.x;
                new.y += target.y - source.y;
            } else {
                let (cx, cy) = rotate(
                    (q.cx() - source.cx()) * sx,
                    (q.cy() - source.cy()) * sy,
                    rotation,
                );
                new.w = q.w * sx;
                new.h = q.h * sy;
                new.x = target.cx() + cx - new.w * 0.5;
                new.y = target.cy() + cy - new.h * 0.5;
                if (positive(&v["scale"]) || !direct) && (scalar - 1.).abs() > 1e-8 {
                    for (k, d) in [
                        ("size", 32.),
                        ("tracking", 0.),
                        ("radius", 0.),
                        ("sw", 0.),
                        ("gap", 12.),
                        ("pad", 0.),
                        ("padL", 0.),
                        ("padT", 0.),
                        ("padR", 0.),
                        ("padB", 0.),
                        ("lineGap", 12.),
                        ("frost", 3.),
                        ("edge", 22.),
                        ("strength", 22.),
                    ] {
                        if node.style.contains_key(k) || k == "size" && node.kind == "text" {
                            node.style.insert(k.into(), json!(node.n(k, d) * scalar));
                        }
                    }
                }
            }
            if frame && is_root && layout::applied(node) {
                if v["w"].is_number() && (sx - 1.).abs() > 1e-6 && layout::flag(node, "hugW") {
                    node.style.insert("hugW".into(), json!(false));
                }
                if v["h"].is_number() && (sy - 1.).abs() > 1e-6 && layout::flag(node, "hugH") {
                    node.style.insert("hugH".into(), json!(false));
                }
            }
            node.b = new;
            node.angle += rotation;
            node.sanitize()?;
        }
        Ok(())
    }
    fn align(&mut self, roots: &[Id], dir: &str) -> R<()> {
        if roots.is_empty() {
            return Ok(());
        }
        let mut union = self.page().bounds(roots).ok_or("Нет слоя")?;
        if roots.len() == 1 {
            let par = self.page().node(roots[0]).map_or(0, |n| n.parent);
            union = self
                .page()
                .node(par)
                .map(|n| n.bounds())
                .ok_or("Для выравнивания выбери несколько слоёв или слой во фрейме")?
        }
        let mut items: Vec<_> = roots
            .iter()
            .filter_map(|i| self.page().node(*i).map(|n| (n.id, n.bounds())))
            .collect();
        let horizontal = dir == "spaceX";
        let spacing = horizontal || dir == "spaceY";
        let mut cursor = if horizontal { union.x } else { union.y };
        let mut gap = 0.;
        if spacing {
            if items.len() < 3 {
                return Err("Выбери хотя бы три слоя");
            }
            items.sort_by(|a, b| {
                if horizontal {
                    a.1.x.total_cmp(&b.1.x)
                } else {
                    a.1.y.total_cmp(&b.1.y)
                }
            });
            let total: f64 = items
                .iter()
                .map(|(_, b)| if horizontal { b.w } else { b.h })
                .sum();
            gap =
                ((if horizontal { union.w } else { union.h }) - total) / (items.len() as f64 - 1.);
        }
        for (id, b) in items {
            let (dx, dy) = match dir {
                "left" => (union.x - b.x, 0.),
                "cx" => (union.cx() - b.cx(), 0.),
                "right" => (union.x + union.w - b.x - b.w, 0.),
                "top" => (0., union.y - b.y),
                "cy" => (0., union.cy() - b.cy()),
                "bottom" => (0., union.y + union.h - b.y - b.h),
                "spaceX" => {
                    let d = cursor - b.x;
                    cursor += b.w + gap;
                    (d, 0.)
                }
                "spaceY" => {
                    let d = cursor - b.y;
                    cursor += b.h + gap;
                    (0., d)
                }
                _ => return Err("Неизвестное выравнивание"),
            };
            self.edit().shift(&[id], dx, dy)
        }
        Ok(())
    }
    fn order(&mut self, roots: &[Id], dir: &str) -> R<()> {
        let mut parents = HashSet::new();
        for i in roots {
            if let Some(n) = self.page().node(*i) {
                parents.insert(n.parent);
            }
        }
        for par in parents {
            let ids: Vec<usize> = self
                .page()
                .nodes
                .iter()
                .enumerate()
                .filter(|(_, n)| n.parent == par)
                .map(|(i, _)| i)
                .collect();
            let mut list: Vec<_> = ids.iter().map(|&i| self.page().nodes[i].clone()).collect();
            let selected = |n: &Node| roots.contains(&n.id);
            match dir {
                "front" => list.sort_by_key(|n| selected(n)),
                "back" => list.sort_by_key(|n| !selected(n)),
                "up" => {
                    for i in (1..list.len()).rev() {
                        if selected(&list[i - 1]) && !selected(&list[i]) {
                            list.swap(i - 1, i)
                        }
                    }
                }
                "down" => {
                    for i in 1..list.len() {
                        if !selected(&list[i - 1]) && selected(&list[i]) {
                            list.swap(i - 1, i)
                        }
                    }
                }
                _ => return Err("Неизвестный порядок"),
            }
            for (i, n) in ids.into_iter().zip(list) {
                self.edit().nodes[i] = n;
            }
        }
        self.edit().reorder()
    }
    fn group(&mut self, roots: &[Id], v: &V) -> R<()> {
        let b = self.page().bounds(roots).ok_or("Сначала выбери слои")?;
        let par = self.page().node(roots[0]).map(|n| n.parent).unwrap_or(0);
        if !roots
            .iter()
            .all(|i| self.page().node(*i).is_some_and(|n| n.parent == par))
        {
            return Err("Слои должны находиться в одном контейнере");
        }
        let gid = self.new_id();
        let pos = self
            .page()
            .nodes
            .iter()
            .rposition(|n| roots.contains(&n.id))
            .ok_or("Нет слоя")?;
        let mut group = Node {
            id: gid,
            parent: par,
            b,
            kind: if positive(&v["frame"]) {
                "frame".into()
            } else {
                "group".into()
            },
            ..Default::default()
        };
        if group.kind == "frame" {
            group.style.insert("mode".into(), json!("none"));
        }
        group.patch(&v["props"])?;
        for n in &mut self.edit().nodes {
            if roots.contains(&n.id) {
                n.parent = gid
            }
        }
        self.edit().nodes.insert(pos, group);
        self.edit().reorder()?;
        self.selection = vec![gid];
        Ok(())
    }
    fn auto_layout(&mut self, roots: &[Id]) -> R<()> {
        if roots.is_empty() {
            return Err("Выбери слои для автокомпоновки");
        }
        let ns: Vec<_> = roots.iter().filter_map(|&i| self.page().node(i)).collect();
        let existing = ns.len() == 1 && ns[0].container();
        if existing && layout::applied(ns[0]) {
            return Ok(());
        }
        let items: Vec<_> = if existing {
            self.page()
                .nodes
                .iter()
                .filter(|n| n.parent == ns[0].id && !n.hidden)
                .collect()
        } else {
            ns.clone()
        };
        let spread = |h: bool| {
            let f = |n: &&Node| if h { n.b.cx() } else { n.b.cy() };
            items.iter().map(f).reduce(f64::max).unwrap_or(0.)
                - items.iter().map(f).reduce(f64::min).unwrap_or(0.)
        };
        let h = spread(true) > spread(false);
        let props = json!({"layout":if h {"h"} else {"v"}, "justify":"start", "layoutAlign":"start", "gap":12,"pad":12});
        if existing {
            let current = self.doc.active;
            let layer = roots[0];
            if let Some(n) = self.doc.pages[current]
                .nodes
                .iter_mut()
                .find(|n| n.id == layer)
            {
                n.patch(&props)?;
            }
            return Ok(());
        }
        let mut p = props;
        p["hugW"] = json!(true);
        p["hugH"] = json!(true);
        self.group(roots, &json!({"frame":true,"props":p}))?;
        let parent = self.selection[0];
        let a: Vec<_> = self
            .page()
            .nodes
            .iter()
            .enumerate()
            .filter(|(_, n)| n.parent == parent)
            .map(|(i, _)| i)
            .collect();
        let mut items: Vec<_> = a.iter().map(|&i| self.page().nodes[i].clone()).collect();
        items.sort_by(|a, b| {
            if h {
                a.b.cx().total_cmp(&b.b.cx())
            } else {
                a.b.cy().total_cmp(&b.b.cy())
            }
        });
        for (i, v) in a.into_iter().zip(items) {
            self.edit().nodes[i] = v;
        }
        self.edit().reorder()
    }
    fn reparent(&mut self, roots: &[Id], v: &V) -> R<()> {
        let target = id(&v["target"]);
        let mode = text(&v["mode"]);
        let inside = mode == "inside";
        let forbidden = self.page().family(roots);
        if forbidden.contains(&target) {
            return Err("Нельзя вложить слой в себя");
        }
        let par = if target == 0 {
            0
        } else {
            let new = self.page().node(target).ok_or("Слой не найден")?;
            if inside {
                if !new.container() {
                    return Err("Нужен фрейм или группа");
                }
                target
            } else {
                new.parent
            }
        };
        if self.page().unavailable(false).contains(&par) {
            return Err("Контейнер заблокирован");
        }
        let mut moved = vec![];
        let mut rest = vec![];
        for mut n in std::mem::take(&mut self.edit().nodes) {
            if roots.contains(&n.id) {
                n.parent = par;
                moved.push(n)
            } else {
                rest.push(n)
            }
        }
        let idx = if inside || target == 0 {
            rest.len()
        } else {
            rest.iter()
                .position(|n| n.id == target)
                .ok_or("Слой не найден")?
                + usize::from(mode == "above")
        };
        rest.splice(idx..idx, moved);
        self.edit().nodes = rest;
        self.edit().clean_empty();
        self.edit().reorder()
    }
    fn mutate(&mut self, v: &V) -> R<()> {
        let act = text(&v["op"]);
        let roots = self.unlocked();
        let index = v["index"].as_u64().unwrap_or(self.doc.active as u64) as usize;
        match act {
            "rename" => self.doc.name = label(text(&v["name"]), "Новый проект"),
            "pageAdd" | "pageCopy" => {
                if self.doc.pages.len() >= 64 {
                    return Err("Достигнут предел в 64 страницы");
                }
                let p = if act == "pageCopy" {
                    let mut p = self.page().clone();
                    p.name = label(&(p.name + " · копия"), "Копия");
                    p
                } else {
                    Page {
                        name: label(
                            text(&v["name"]),
                            &format!("Страница {}", self.doc.pages.len() + 1),
                        ),
                        color: "#ECEEF1".into(),
                        ..Default::default()
                    }
                };
                self.doc.pages.push(p);
                self.doc.active = self.doc.pages.len() - 1;
                self.selection.clear();
            }
            "pageDelete" => {
                if self.doc.pages.len() <= 1 || index >= self.doc.pages.len() {
                    return Err("Нельзя удалить последнюю страницу");
                }
                self.doc.pages.remove(index);
                self.doc.active = index.min(self.doc.pages.len() - 1);
                self.selection.clear()
            }
            "pageName" => {
                let page = self.doc.pages.get_mut(index).ok_or("Нет такой страницы")?;
                page.name = label(text(&v["name"]), &page.name)
            }
            "pageColor" => {
                if color(text(&v["color"])) {
                    self.edit().color = text(&v["color"]).to_string()
                }
            }
            "guide" => {
                let p = self.edit();
                if positive(&v["clear"]) {
                    p.guides.clear()
                } else if positive(&v["delete"]) {
                    if index < p.guides.len() {
                        p.guides.remove(index);
                    }
                } else {
                    let g = Guide {
                        axis: if text(&v["axis"]) == "x" { "x" } else { "y" }.into(),
                        at: rr(num(&v["at"], 0.).clamp(-1e6, 1e6)),
                    };
                    if v["index"].is_u64() && index < p.guides.len() {
                        p.guides[index] = g
                    } else if p.guides.len() < 512 {
                        p.guides.push(g)
                    }
                }
            }
            "insert" => self.insert(
                &v["nodes"],
                num(&v["dx"], 0.),
                num(&v["dy"], 0.),
                if v["parent"].is_u64() {
                    Some(id(&v["parent"]))
                } else {
                    None
                },
            )?,
            "symbolMake" | "symbolRelease" | "symbolDetach" | "symbolInsert" => {
                let origin = if act == "symbolInsert" {
                    id(&v["id"])
                } else {
                    if roots.len() != 1 {
                        return Err("Выбери один незаблокированный слой");
                    }
                    roots[0]
                };
                let n = self.page().node(origin).ok_or("Слой не найден")?.clone();
                if act == "symbolInsert" {
                    if !crate::symbol::is_master(&n) || n.container() {
                        return Err("Оригинал не найден");
                    }
                    let mut data = n.clone();
                    crate::symbol::flatten(&mut data);
                    let par = if v["parent"].is_u64() {
                        Some(id(&v["parent"]))
                    } else {
                        None
                    };
                    self.insert(&json!([data]), num(&v["dx"], 24.), num(&v["dy"], 24.), par)?;
                    let child = self.selection[0];
                    self.edit()
                        .nodes
                        .iter_mut()
                        .find(|m| m.id == child)
                        .unwrap()
                        .style
                        .insert("symbolOf".into(), json!(origin));
                } else {
                    let node = self
                        .edit()
                        .nodes
                        .iter_mut()
                        .find(|m| m.id == origin)
                        .unwrap();
                    match act {
                        "symbolMake" => {
                            if n.container()
                                || crate::symbol::source(&n) != 0
                                || crate::symbol::is_master(&n)
                            {
                                return Err("Выбери отдельный обычный слой");
                            }
                            node.style.insert("symbolMaster".into(), json!(true));
                        }
                        "symbolRelease" => {
                            if !crate::symbol::is_master(&n) {
                                return Err("Это не оригинал");
                            }
                            crate::symbol::flatten(node);
                        }
                        _ => {
                            if crate::symbol::source(&n) == 0 {
                                return Err("Это не экземпляр");
                            }
                            crate::symbol::flatten(node);
                        }
                    }
                }
            }
            "duplicate" => {
                let ns = self.copy();
                self.insert(&ns, num(&v["dx"], 18.), num(&v["dy"], 18.), None)?
            }
            "delete" => {
                let fam = self.page().family(&roots);
                self.edit().nodes.retain(|n| !fam.contains(&n.id));
                self.edit().clean_empty();
                self.selection.clear()
            }
            "group" => self.group(&roots, v)?,
            "autoLayout" => self.auto_layout(&roots)?,
            "ungroup" => {
                let mut children = vec![];
                for i in &roots {
                    if let Some(n) = self.page().node(*i) {
                        if !n.container() {
                            continue;
                        }
                        let parent = n.parent;
                        for c in &mut self.edit().nodes {
                            if c.parent == *i {
                                c.parent = parent;
                                children.push(c.id)
                            }
                        }
                        self.edit().nodes.retain(|a| a.id != *i)
                    }
                }
                self.selection = children;
                self.edit().reorder()?
            }
            "order" => self.order(&roots, text(&v["dir"]))?,
            "reparent" => self.reparent(&roots, v)?,
            "align" => self.align(&roots, text(&v["dir"]))?,
            "transform" => self.transform(&roots, v)?,
            "convert" => {
                for n in &mut self.edit().nodes {
                    if roots.contains(&n.id) {
                        if crate::symbol::source(n) != 0 {
                            return Err("Сначала отвяжи экземпляр");
                        }
                        n.as_path()?
                    }
                }
            }
            "mirror" => {
                let b = self
                    .page()
                    .bounds(&roots)
                    .ok_or("Выбери хотя бы один слой")?;
                let horizontal = text(&v["axis"]) == "x";
                let family = self.page().family(&roots);
                for n in &mut self.edit().nodes {
                    if !family.contains(&n.id) {
                        continue;
                    }
                    if horizontal {
                        n.b.x = 2. * b.cx() - n.b.x - n.b.w
                    } else {
                        n.b.y = 2. * b.cy() - n.b.y - n.b.h
                    }
                    n.angle = -n.angle;
                    if n.kind != "group" {
                        let key = if horizontal { "flipX" } else { "flipY" };
                        let is_flipped = n.style.get(key).and_then(V::as_bool).unwrap_or(false);
                        n.style.insert(key.into(), json!(!is_flipped));
                    }
                    if n.container() && n.s("layout") == if horizontal { "h" } else { "v" } {
                        let reverse = n.style.get("reverse").and_then(V::as_bool).unwrap_or(false);
                        n.style.insert("reverse".into(), json!(!reverse));
                    }
                    n.sanitize()?;
                }
            }
            "patch" => {
                let p = &v["props"];
                let ids = if id(&v["id"]) > 0 {
                    vec![id(&v["id"])]
                } else {
                    self.selected()
                };
                let blocked = self.page().unavailable(false);
                for n in &mut self.edit().nodes {
                    if !ids.contains(&n.id) {
                        continue;
                    }
                    if blocked.contains(&n.id) {
                        if !p["locked"].is_null() {
                            n.locked = positive(&p["locked"])
                        }
                        if !p["hidden"].is_null() {
                            n.hidden = positive(&p["hidden"])
                        }
                        continue;
                    }
                    if crate::symbol::source(n) != 0
                        && p.as_object().is_some_and(|m| {
                            m.keys().any(|k| {
                                !crate::symbol::independent(k)
                                    && !matches!(&k[..], "name" | "locked" | "hidden")
                            })
                        })
                    {
                        return Err("Измени оригинал или отвяжи экземпляр");
                    }
                    n.patch(p)?
                }
            }
            "styleCreate" | "styleEdit" => {
                self.doc.set_style(
                    text(&v["key"]),
                    text(&v["name"]),
                    text(&v["color"]),
                    act == "styleCreate",
                )?;
                if act == "styleCreate" && !v["field"].is_null() {
                    self.mutate(&json!({"op":"styleBind","field":v["field"],"key":v["key"]}))?;
                }
            }
            "styleDelete" => self.doc.remove_style(text(&v["key"]))?,
            "styleBind" | "styleUnbind" => {
                let field = text(&v["field"]);
                if !color_style::known_field(field) {
                    return Err("Неверный параметр цвета");
                }
                let key = text(&v["key"]);
                let value = if act == "styleBind" {
                    Some(
                        self.doc.color_styles[self.doc.style_index(key)?]
                            .color
                            .clone(),
                    )
                } else {
                    None
                };
                let mut updated = false;
                for n in &mut self.edit().nodes {
                    if roots.contains(&n.id) && color_style::layer_has_color(n, field) {
                        if let Some(c) = &value {
                            n.color_styles.insert(field.into(), key.into());
                            n.style.insert(field.into(), json!(c));
                        } else {
                            n.color_styles.remove(field);
                        }
                        updated = true;
                    }
                }
                if !updated {
                    return Err("Нет доступного слоя с таким цветовым свойством");
                }
            }
            "replaceColor" => {
                let old = text(&v["old"]);
                let new = text(&v["new"]);
                if !color(old) || !color(new) {
                    return Err("Неверный цвет");
                }
                for p in &mut self.doc.pages {
                    let blocked = p.unavailable(false);
                    for n in &mut p.nodes {
                        if blocked.contains(&n.id) {
                            continue;
                        }
                        for field in ["fill", "fill2", "stroke", "shadowColor"] {
                            if !n.color_styles.contains_key(field)
                                && n.s(field).eq_ignore_ascii_case(old)
                            {
                                n.style.insert(field.into(), json!(new));
                            }
                        }
                    }
                }
            }
            "batch" => {
                let a = v["commands"].as_array().ok_or("Нет действий")?;
                if a.len() > 128 {
                    return Err("Слишком много действий");
                }
                for c in a {
                    if text(&c["op"]) == "batch" {
                        return Err("Вложенное действие");
                    }
                    self.mutate(c)?
                }
            }
            _ => return Err("Неизвестная операция"),
        }
        if self.doc.pages.iter().map(|p| p.nodes.len()).sum::<usize>() > 10000 {
            return Err("В проекте больше 10 000 слоёв");
        }
        // Global named colors may update masters on other pages. For ordinary
        // changes only the active page is touched. A cloned scene is one undo step.
        if matches!(
            act,
            "styleEdit" | "styleDelete" | "styleCreate" | "replaceColor"
        ) {
            for p in &mut self.doc.pages {
                crate::symbol::resolve(p)
            }
        } else {
            crate::symbol::resolve(self.edit());
        }
        self.edit().reflow();
        self.selection = self.selected();
        Ok(())
    }
    pub fn copy(&self) -> V {
        let r = self.page().family(&self.selected());
        json!(self
            .page()
            .nodes
            .iter()
            .filter(|n| r.contains(&n.id))
            .collect::<Vec<_>>())
    }
}
#[derive(Default)]
pub struct Engine {
    pub state: Scene,
    before: VecDeque<(String, Scene, usize)>,
    after: Vec<(String, Scene)>,
    txn: Option<(String, Scene)>,
    mem: usize,
    pub rev: u32,
}
impl Engine {
    fn snap(&self) -> V {
        let scene = &self.state;
        let p = scene.page();
        let sel = &scene.selection;
        let bounds = p.bounds(sel);
        let single = if sel.len() == 1 { p.node(sel[0]) } else { None };
        json!({"page":p,"name":scene.doc.name,"pages":scene.doc.pages.iter().map(|p|json!({"name":p.name,"count":p.nodes.len()})).collect::<Vec<_>>(),"active":scene.doc.active,"colorStyles":scene.doc.color_styles,
 "sel":sel,"bounds":bounds,"box":single.map(|n|n.b).or(bounds),"undo":self.before.back().map(|v|&v.0),"redo":self.after.last().map(|v|&v.0),"history":self.before.iter().rev().take(30).map(|e|&e.0).collect::<Vec<_>>(),"rev":self.rev})
    }
    fn remember(&mut self, name: String, scene: Scene) {
        let size = serde_json::to_vec(&scene.doc).map(|s| s.len()).unwrap_or(0);
        self.mem += size;
        self.before.push_back((name, scene, size));
        while self.before.len() > 80 || (self.mem > 8_000_000 && self.before.len() > 1) {
            if let Some((_, _, bytes)) = self.before.pop_front() {
                self.mem = self.mem.saturating_sub(bytes)
            }
        }
        self.rev = self.rev.wrapping_add(1)
    }
    fn commit(&mut self) {
        if let Some((name, s)) = self.txn.take() {
            if s.doc != self.state.doc {
                self.remember(name, s);
                self.after.clear()
            }
        }
    }
    fn cancel(&mut self) {
        if let Some((_, s)) = self.txn.take() {
            self.state = s;
        }
    }
    fn action(&mut self, v: &V) -> R<V> {
        let op = text(&v["op"]);
        let title = label(text(&v["label"]), "Изменение");
        match op {
            "get" => {}
            "open" => {
                let mut d: Doc = serde_json::from_value(v["doc"].clone())
                    .map_err(|_| "Не удалось прочитать проект")?;
                d.sanitize()?;
                if positive(&v["validate"]) {
                    return Ok(json!({"valid":true}));
                }
                *self = Self::default();
                self.state.doc = d;
                self.state.selection = self.state.page().effective(&ids(&v["sel"]));
            }
            "save" => return Ok(json!(self.state.doc)),
            "styleUsage" => return Ok(self.state.doc.style_usage()),
            "styleSelect" => {
                let key = text(&v["key"]);
                self.state.doc.style_index(key)?;
                let blocked = self.state.page().unavailable(true);
                self.state.selection = self
                    .state
                    .page()
                    .nodes
                    .iter()
                    .filter(|n| {
                        !blocked.contains(&n.id) && n.color_styles.values().any(|k| k == key)
                    })
                    .map(|n| n.id)
                    .collect();
                self.state.selection = self.state.selected();
            }

            "copy" => return Ok(self.state.copy()),
            "snap" => {
                return Ok(self.state.page().snap(
                    &ids(&v["exclude"]),
                    Box2::rect(v, Box2::default()),
                    num(&v["tolerance"], 4.),
                    num(&v["grid"], 0.),
                ))
            }
            "hit" => {
                let p = self.state.page();
                let x = num(&v["x"], 0.);
                let y = num(&v["y"], 0.);
                let tol = num(&v["tol"], 0.);
                let mut blocked = p.unavailable(true);
                let mut hits = vec![];
                for n in &p.nodes {
                    if blocked.contains(&n.id) || blocked.contains(&n.parent) {
                        blocked.insert(n.id);
                        continue;
                    }
                    if n.hit(x, y, tol) {
                        hits.push(n.id)
                    } else if n.kind == "frame"
                        && n.style.get("clip").and_then(V::as_bool) != Some(false)
                    {
                        blocked.insert(n.id);
                    }
                }
                hits.reverse();
                return Ok(json!(hits));
            }
            "marquee" => {
                let rect = Box2::rect(v, Box2::default());
                let b = self.state.page().unavailable(true);
                let parent = id(&v["parent"]);
                let mut picked = if positive(&v["add"]) {
                    ids(&v["prior"])
                } else {
                    vec![]
                };
                for n in &self.state.page().nodes {
                    if n.parent != parent || b.contains(&n.id) {
                        continue;
                    }
                    let r = n.bounds();
                    if if n.kind == "frame" || positive(&v["contained"]) {
                        rect.contains(&r)
                    } else {
                        rect.intersects(&r)
                    } {
                        picked.push(n.id)
                    }
                }
                self.state.selection = self.state.page().effective(&picked)
            }
            "select" => {
                let mut target = ids(&v["ids"]);
                if positive(&v["all"]) {
                    let p = self.state.page();
                    let b = p.unavailable(true);
                    target = p
                        .nodes
                        .iter()
                        .filter(|n| n.parent == id(&v["parent"]) && !b.contains(&n.id))
                        .map(|n| n.id)
                        .collect()
                }
                if positive(&v["toggle"]) {
                    let mut old = self.state.selection.clone();
                    for i in target {
                        if old.contains(&i) {
                            old.retain(|n| *n != i)
                        } else {
                            old.push(i)
                        }
                    }
                    target = old;
                }
                self.state.selection = self.state.page().effective(&target)
            }
            "switch" => {
                self.commit();
                let idx = id(&v["index"]) as usize;
                if idx < self.state.doc.pages.len() {
                    self.state.doc.active = idx;
                    self.state.selection.clear();
                    self.rev = self.rev.wrapping_add(1)
                }
            }
            "begin" => {
                self.commit();
                self.txn = Some((title, self.state.clone()))
            }
            "commit" => self.commit(),
            "cancel" => self.cancel(),
            "undo" => {
                self.cancel();
                for _ in 0..id(&v["steps"]).clamp(1, 80) {
                    if let Some((title, s, size)) = self.before.pop_back() {
                        self.mem = self.mem.saturating_sub(size);
                        let old = std::mem::replace(&mut self.state, s);
                        self.after.push((title, old));
                        self.rev = self.rev.wrapping_add(1)
                    }
                }
            }
            "redo" => {
                self.cancel();
                if let Some((title, s)) = self.after.pop() {
                    let old = std::mem::replace(&mut self.state, s);
                    self.remember(title, old)
                }
            }
            _ => {
                if let Some((_, base)) = &self.txn {
                    let mut scene = base.clone();
                    scene.mutate(v)?;
                    self.state = scene
                } else {
                    let mut scene = self.state.clone();
                    scene.mutate(v)?;
                    let old = std::mem::replace(&mut self.state, scene);
                    if self.state.doc != old.doc {
                        self.remember(title, old);
                        self.after.clear()
                    }
                }
            }
        }
        Ok(self.snap())
    }
    pub fn run(&mut self, v: &V) -> V {
        self.action(v).unwrap_or_else(|e| json!({"error":e}))
    }
}
