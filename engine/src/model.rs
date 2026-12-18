//! Kroma document v1. Scene coordinates are absolute, parent links determine clipping,
//! inherited state and z order. All incoming documents are normalized before use.
use crate::color_style::{self, ColorStyle};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map as M, Value as V};
use std::collections::{BTreeMap, HashMap, HashSet};
pub type R<T> = Result<T, &'static str>;
pub type Id = u32;
pub const LIMIT: usize = 3000;
pub fn num(v: &V, default: f64) -> f64 {
    v.as_f64().filter(|a| a.is_finite()).unwrap_or(default)
}
pub fn text(v: &V) -> &str {
    v.as_str().unwrap_or_default()
}
pub fn id(v: &V) -> Id {
    v.as_u64()
        .and_then(|a| u32::try_from(a).ok())
        .unwrap_or_default()
}
pub fn ids(v: &V) -> Vec<Id> {
    v.as_array()
        .iter()
        .flat_map(|a| a.iter().map(id))
        .filter(|i| *i != 0)
        .collect()
}
pub fn positive(v: &V) -> bool {
    v.as_bool().unwrap_or(false)
}
pub fn label(s: &str, d: &str) -> String {
    let a = s
        .trim()
        .chars()
        .take(120)
        .filter(|c| !c.is_control())
        .collect::<String>();
    if a.is_empty() {
        d.to_owned()
    } else {
        a
    }
}
pub fn color(c: &str) -> bool {
    c.len() == 7 && c.starts_with('#') && c.as_bytes()[1..].iter().all(|b| b.is_ascii_hexdigit())
}
pub fn rr(a: f64) -> f64 {
    (a * 1000.0).round() / 1000.0
}
pub fn rotate(x: f64, y: f64, a: f64) -> (f64, f64) {
    let (s, c) = a.to_radians().sin_cos();
    (x * c - y * s, x * s + y * c)
}
#[derive(Default, Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Box2 {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}
impl Box2 {
    pub fn cx(&self) -> f64 {
        self.x + self.w * 0.5
    }
    pub fn cy(&self) -> f64 {
        self.y + self.h * 0.5
    }
    pub fn rect(v: &V, d: Self) -> Self {
        Self {
            x: num(&v["x"], d.x).clamp(-1e6, 1e6),
            y: num(&v["y"], d.y).clamp(-1e6, 1e6),
            w: num(&v["w"], d.w).clamp(0.1, 1e5),
            h: num(&v["h"], d.h).clamp(0.1, 1e5),
        }
    }
    pub fn join(self, o: Self) -> Self {
        let x = self.x.min(o.x);
        let y = self.y.min(o.y);
        Self {
            x,
            y,
            w: (self.x + self.w).max(o.x + o.w) - x,
            h: (self.y + self.h).max(o.y + o.h) - y,
        }
    }
    pub fn rotated(&self, a: f64) -> Self {
        let (s, c) = a.to_radians().sin_cos();
        let w = c.abs() * self.w + s.abs() * self.h;
        let h = c.abs() * self.h + s.abs() * self.w;
        Self {
            x: self.cx() - w * 0.5,
            y: self.cy() - h * 0.5,
            w,
            h,
        }
    }
    pub fn intersects(&self, b: &Self) -> bool {
        self.x < b.x + b.w && self.y < b.y + b.h && self.x + self.w > b.x && self.y + self.h > b.y
    }
    pub fn contains(&self, b: &Self) -> bool {
        self.x <= b.x
            && self.y <= b.y
            && self.x + self.w >= b.x + b.w
            && self.y + self.h >= b.y + b.h
    }
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Node {
    pub id: Id,
    pub parent: Id,
    pub name: String,
    pub kind: String,
    #[serde(flatten)]
    pub b: Box2,
    pub angle: f64,
    pub hidden: bool,
    pub locked: bool,
    #[serde(rename = "colorStyles", skip_serializing_if = "BTreeMap::is_empty")]
    pub color_styles: BTreeMap<String, String>,
    #[serde(flatten)]
    pub style: M<String, V>,
}
impl Default for Node {
    fn default() -> Self {
        Self {
            id: 0,
            parent: 0,
            name: "".into(),
            kind: "rect".into(),
            b: Box2 {
                x: 0.,
                y: 0.,
                w: 160.,
                h: 100.,
            },
            angle: 0.,
            hidden: false,
            locked: false,
            color_styles: BTreeMap::new(),
            style: M::new(),
        }
    }
}
impl Node {
    pub fn container(&self) -> bool {
        matches!(&self.kind[..], "group" | "frame")
    }
    pub fn bounds(&self) -> Box2 {
        self.b.rotated(self.angle)
    }
    pub fn n(&self, k: &str, d: f64) -> f64 {
        self.style.get(k).map(|v| num(v, d)).unwrap_or(d)
    }
    pub fn s(&self, k: &str) -> &str {
        self.style.get(k).map(text).unwrap_or("")
    }
    pub fn sanitize(&mut self) -> R<()> {
        let k = &self.kind[..];
        if !matches!(
            k,
            "rect"
                | "frame"
                | "ellipse"
                | "polygon"
                | "star"
                | "text"
                | "line"
                | "path"
                | "image"
                | "group"
                | "orbit"
        ) {
            return Err("Неизвестный тип слоя");
        }
        self.name = label(
            &self.name,
            match k {
                "frame" => "Фрейм",
                "ellipse" => "Эллипс",
                "star" => "Звезда",
                "polygon" => "Многоугольник",
                "group" => "Группа",
                "line" => "Линия",
                "image" => "Изображение",
                "path" => "Контур",
                "text" => "Текст",
                "orbit" => "Орбита",
                _ => "Прямоугольник",
            },
        );
        self.angle = if k == "group" {
            0.
        } else {
            rr((self.angle + 180.).rem_euclid(360.) - 180.)
        };
        self.b = Box2 {
            x: rr(self.b.x.clamp(-1e6, 1e6)),
            y: rr(self.b.y.clamp(-1e6, 1e6)),
            w: rr(self.b.w.clamp(0.1, 1e5)),
            h: rr(self.b.h.clamp(0.1, 1e5)),
        };
        if k == "text"
            && self
                .style
                .get("text")
                .is_some_and(|v| text(v).len() > 65000)
        {
            return Err("Слишком длинный текст: разбей его на несколько слоёв");
        }
        self.color_styles
            .retain(|field, key| color_style::known_field(field) && color_style::check_key(key));
        self.style.retain(|key, v| {
            let a = &key[..];
            let range = match a {
                "opacity" | "alpha" | "shade" | "shine" | "dispersion" | "spring" | "tint"
                | "ratio" | "saturation" | "mix" => (0., 100.),
                "radius" => (0., 50000.),
                "sw" => (0., 1024.),
                "blur" | "frost" | "edge" => (0., 240.),
                "sx" | "sy" | "strength" => (-1000., 1000.),
                "light" | "grad" | "phase" => (-360., 360.),
                "magnify" => (100., 250.),
                "size" => (1., 4096.),
                "weight" => (100., 900.),
                "tracking" => (-100., 1000.),
                "leading" => (0.4, 5.),
                "sides" => (3., 64.),
                "loops" => (1., 10.),
                "density" => (8., 512.),
                "fat" => (1., 99.),
                "gap" | "pad" | "padL" | "padT" | "padR" | "padB" | "lineGap" => (0., 10000.),
                "symbolMaster" => {
                    return !matches!(k, "group" | "frame") && v.as_bool() == Some(true)
                }
                "symbolOf" => {
                    return !matches!(k, "group" | "frame") && id(v) > 0 && id(v) <= 1_000_000_000
                }
                "dst" => (0., 4294967295.),
                "fill" | "fill2" | "stroke" | "shadowColor" => return color(text(v)),
                "glass" | "shadow" | "closed" | "clip" | "bold" | "italic" | "underline"
                | "flipX" | "flipY" | "arrow" | "dashed" | "ring" | "wrap" | "reverse"
                | "layoutWrap" | "layoutSeparate" | "hugW" | "hugH" | "layoutFree" => {
                    return v.is_boolean()
                }
                "mode" => return matches!(text(v), "solid" | "linear" | "radial" | "none"),
                "fit" => return matches!(text(v), "cover" | "contain" | "stretch"),
                "layout" => return matches!(text(v), "off" | "h" | "v"),
                "layoutAlign" => return matches!(text(v), "start" | "center" | "end"),
                "justify" => return matches!(text(v), "start" | "center" | "end" | "between"),
                "align" => return matches!(text(v), "left" | "center" | "right"),
                "blend" => {
                    return matches!(
                        text(v),
                        "source-over"
                            | "multiply"
                            | "screen"
                            | "overlay"
                            | "darken"
                            | "lighten"
                            | "difference"
                            | "color-burn"
                    )
                }
                "font" => {
                    return matches!(
                        text(v),
                        "Inter"
                            | "Arial"
                            | "Georgia"
                            | "Times New Roman"
                            | "Courier New"
                            | "Verdana"
                            | "Trebuchet MS"
                            | "Impact"
                    )
                }
                "asset" => {
                    return !text(v).is_empty()
                        && text(v).len() < 100
                        && text(v)
                            .bytes()
                            .all(|c| c.is_ascii_alphanumeric() || c == b'-')
                }
                "text" => return v.is_string() && text(v).len() <= 65000,
                "points" => {
                    return v.as_array().is_some_and(|pts| {
                        (2..=4096).contains(&pts.len())
                            && pts.iter().all(|p| {
                                p.as_array().is_some_and(|a| {
                                    a.len() == 6
                                        && a.iter()
                                            .all(|x| x.as_f64().is_some_and(|n| n.abs() <= 1e5))
                                })
                            })
                    })
                }
                _ => return false,
            };
            if !v.is_number() {
                return false;
            }
            if a != "dst" {
                *v = json!(rr(num(v, 0.).clamp(range.0, range.1)))
            }
            true
        });
        if self.style.contains_key("symbolOf") && self.style.contains_key("symbolMaster") {
            return Err("Слой не может быть одновременно оригиналом и экземпляром");
        }
        if k == "path" && !self.style.contains_key("points") {
            return Err("Контур без точек или больше 4096 узлов");
        }
        if k == "image" && !self.style.contains_key("asset") {
            return Err("Нет изображения");
        }
        Ok(())
    }
    pub fn patch(&mut self, v: &V) -> R<()> {
        if let Some(m) = v.as_object() {
            for (k, a) in m {
                match &k[..] {
                    "x" | "y" | "w" | "h" | "id" | "kind" | "parent" | "angle" | "symbolOf"
                    | "symbolMaster" | "__proto__" => {}
                    "name" => self.name = label(text(a), &self.name),
                    "hidden" => self.hidden = positive(a),
                    "locked" => self.locked = positive(a),
                    _ => {
                        if color_style::known_field(k) {
                            self.color_styles.remove(k);
                        }
                        if a.is_null() {
                            self.style.remove(k);
                        } else {
                            self.style.insert(k.clone(), a.clone());
                        }
                    }
                }
            }
        }
        self.sanitize()
    }
    pub fn hit(&self, x: f64, y: f64, tol: f64) -> bool {
        let b = self.b;
        let (dx, dy) = rotate(x - b.cx(), y - b.cy(), -self.angle);
        let px = dx.abs() - b.w * 0.5;
        let py = dy.abs() - b.h * 0.5;
        if px > tol || py > tol {
            return false;
        }
        match &self.kind[..] {
            "ellipse" => (dx / (b.w * 0.5 + tol)).powi(2) + (dy / (b.h * 0.5 + tol)).powi(2) <= 1.,
            "rect" | "frame" => {
                let r = self.n("radius", 0.).min(b.w.min(b.h) * 0.5);
                (px + r).max(0.).hypot((py + r).max(0.)) <= r + tol
            }
            _ => true,
        }
    }
}
#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq)]
#[serde(default)]
pub struct Guide {
    pub axis: String,
    pub at: f64,
}
#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq)]
#[serde(default)]
pub struct Page {
    pub name: String,
    pub nodes: Vec<Node>,
    pub guides: Vec<Guide>,
    pub color: String,
}
impl Page {
    pub fn node(&self, i: Id) -> Option<&Node> {
        self.nodes.iter().find(|a| a.id == i)
    }
    pub fn sanitize(&mut self) -> R<()> {
        self.name = label(&self.name, "Страница");
        if !color(&self.color) {
            self.color = "#ECEEF1".into()
        }
        if self.guides.len() > 512 {
            return Err("Слишком много направляющих");
        }
        self.guides
            .retain(|g| matches!(g.axis.as_str(), "x" | "y") && g.at.abs() <= 1e6);
        for n in &mut self.nodes {
            n.sanitize()?
        }
        self.reorder()?;
        self.reflow();
        Ok(())
    }
    pub fn reorder(&mut self) -> R<()> {
        if self.nodes.len() > LIMIT {
            return Err("На странице не больше 3000 слоёв");
        }
        let mut by_par: HashMap<Id, Vec<Id>> = HashMap::new();
        let mut by_id = HashMap::new();
        for n in std::mem::take(&mut self.nodes) {
            if n.id == 0 || n.id > 1_000_000_000 {
                return Err("Неверный номер слоя");
            }
            by_par.entry(n.parent).or_default().push(n.id);
            if by_id.insert(n.id, n).is_some() {
                return Err("Совпадающие номера слоёв");
            }
        }
        let mut stack = vec![(0, 0)];
        while let Some((id, depth)) = stack.pop() {
            if depth > 32 {
                return Err("Не больше 32 уровней вложенности");
            }
            if id != 0 {
                let n = by_id.remove(&id).ok_or("Неверная связь слоёв")?;
                if by_par.contains_key(&id) && !n.container() {
                    return Err("Нужен фрейм или группа");
                }
                self.nodes.push(n)
            }
            if let Some(ch) = by_par.get(&id) {
                for &c in ch.iter().rev() {
                    stack.push((c, depth + 1))
                }
            }
        }
        if !by_id.is_empty() {
            return Err("Цикл или потерянная группа в слоях");
        }
        Ok(())
    }
    pub fn family(&self, roots: &[Id]) -> HashSet<Id> {
        let mut seen = roots.iter().copied().collect::<HashSet<_>>();
        for n in &self.nodes {
            if seen.contains(&n.parent) {
                seen.insert(n.id);
            }
        }
        seen
    }
    pub fn effective(&self, roots: &[Id]) -> Vec<Id> {
        let mut seen = HashSet::new();
        let set = roots.iter().copied().collect::<HashSet<_>>();
        let mut res = vec![];
        for n in &self.nodes {
            if seen.contains(&n.parent) {
                seen.insert(n.id);
            } else if set.contains(&n.id) {
                seen.insert(n.id);
                res.push(n.id)
            }
        }
        res
    }
    pub fn unavailable(&self, hide: bool) -> HashSet<Id> {
        let mut s = HashSet::new();
        for n in &self.nodes {
            if n.locked || (hide && n.hidden) || s.contains(&n.parent) {
                s.insert(n.id);
            }
        }
        s
    }
    pub fn bounds(&self, roots: &[Id]) -> Option<Box2> {
        let roots = roots.iter().copied().collect::<HashSet<_>>();
        self.nodes
            .iter()
            .filter(|n| roots.contains(&n.id))
            .map(Node::bounds)
            .reduce(Box2::join)
    }
    pub fn shift(&mut self, roots: &[Id], x: f64, y: f64) {
        let all = self.family(roots);
        for n in &mut self.nodes {
            if all.contains(&n.id) {
                n.b.x = rr(n.b.x + x);
                n.b.y = rr(n.b.y + y)
            }
        }
    }
    pub fn reflow(&mut self) {
        crate::layout::reflow(self)
    }
    pub fn clean_empty(&mut self) {
        loop {
            let used = self.nodes.iter().map(|n| n.parent).collect::<HashSet<_>>();
            let n = self.nodes.len();
            self.nodes
                .retain(|a| a.kind != "group" || used.contains(&a.id));
            if n == self.nodes.len() {
                break;
            }
        }
    }
    pub fn snap(&self, roots: &[Id], b: Box2, tol: f64, grid: f64) -> V {
        let mut excluded = self.family(roots);
        let mut best = [tol.abs() + 1.; 2];
        let mut delta = [0.; 2];
        let mut lines = [None; 2];
        let mut update = |axis: usize, t: f64| {
            let edges = if axis == 0 {
                [b.x, b.cx(), b.x + b.w]
            } else {
                [b.y, b.cy(), b.y + b.h]
            };
            for e in edges {
                let diff = t - e;
                if diff.abs() < best[axis] && diff.abs() <= tol {
                    delta[axis] = rr(diff);
                    best[axis] = diff.abs();
                    lines[axis] = Some(t)
                }
            }
        };
        for g in &self.guides {
            update(if g.axis == "x" { 0 } else { 1 }, g.at)
        }
        for n in &self.nodes {
            if n.hidden || excluded.contains(&n.parent) {
                excluded.insert(n.id);
            }
            if excluded.contains(&n.id) || n.kind == "group" {
                continue;
            }
            let a = n.bounds();
            for t in [a.x, a.cx(), a.x + a.w] {
                update(0, t)
            }
            for t in [a.y, a.cy(), a.y + a.h] {
                update(1, t)
            }
        }
        if grid >= 1. {
            for (i, v) in [b.x, b.y].iter().enumerate() {
                if lines[i].is_none() {
                    delta[i] = rr((v / grid).round() * grid - v)
                }
            }
        }
        json!({"dx":delta[0],"dy":delta[1],"x":lines[0],"y":lines[1]})
    }
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Doc {
    pub version: u32,
    pub name: String,
    pub pages: Vec<Page>,
    pub active: usize,
    #[serde(rename = "colorStyles", skip_serializing_if = "Vec::is_empty")]
    pub color_styles: Vec<ColorStyle>,
}
impl Default for Doc {
    fn default() -> Self {
        Self {
            version: 1,
            name: "Новый проект".into(),
            pages: vec![Page {
                name: "Страница 1".into(),
                color: "#ECEEF1".into(),
                ..Default::default()
            }],
            active: 0,
            color_styles: Vec::new(),
        }
    }
}
impl Doc {
    pub fn sanitize(&mut self) -> R<()> {
        if self.version != 1 {
            return Err("Неподдерживаемая версия проекта");
        }
        self.name = label(&self.name, "Новый проект");
        if self.pages.is_empty() || self.pages.len() > 64 || self.active >= self.pages.len() {
            return Err("Ошибка числа страниц");
        }
        let mut count = 0;
        for p in &mut self.pages {
            count += p.nodes.len();
            if count > 10000 {
                return Err("В проекте больше 10 000 слоёв");
            }
            p.sanitize()?
        }
        self.validate_color_styles()?;
        for p in &mut self.pages {
            crate::symbol::resolve(p)
        }
        Ok(())
    }
    pub fn page(&self) -> &Page {
        &self.pages[self.active]
    }
    pub fn edit(&mut self) -> &mut Page {
        &mut self.pages[self.active]
    }
}
