//! Project-level named colors. Resolved colors stay in Node::style so exports,
//! old editors and clipboard operations can read the exact fallback color.
use crate::model::*;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value as V};
use std::collections::HashMap;

pub const MAX_STYLES: usize = 64;
pub const FIELDS: [&str; 4] = ["fill", "fill2", "stroke", "shadowColor"];

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ColorStyle {
    pub key: String,
    pub name: String,
    pub color: String,
}
pub fn check_key(k: &str) -> bool {
    k.len() == 32
        && k.bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}
pub fn known_field(field: &str) -> bool {
    FIELDS.contains(&field)
}
pub fn layer_has_color(n: &Node, field: &str) -> bool {
    n.kind != "group"
        && match field {
            "fill" | "fill2" => !matches!(&n.kind[..], "image" | "line"),
            "stroke" | "shadowColor" => true,
            _ => false,
        }
}

impl Doc {
    pub fn validate_color_styles(&mut self) -> R<()> {
        if self.color_styles.len() > MAX_STYLES {
            return Err("Не больше 64 цветовых стилей в проекте");
        }
        let mut keys = std::collections::HashSet::new();
        for s in &mut self.color_styles {
            if !check_key(&s.key) || !color(&s.color) || !keys.insert(s.key.clone()) {
                return Err("Повреждён цветовой стиль проекта");
            }
            s.name = label(&s.name, "Цвет");
            s.color.make_ascii_uppercase();
        }
        let values = colors(&self.color_styles);
        for p in &mut self.pages {
            for n in &mut p.nodes {
                apply_values(n, &values)
            }
        }
        Ok(())
    }
    pub fn style_index(&self, key: &str) -> R<usize> {
        self.color_styles
            .iter()
            .position(|s| s.key == key)
            .ok_or("Цветовой стиль не найден")
    }
    pub fn style_usage(&self) -> V {
        let mut a = HashMap::<&str, (usize, usize, usize)>::new();
        for (i, p) in self.pages.iter().enumerate() {
            for n in &p.nodes {
                for key in n.color_styles.values() {
                    let counts = a.entry(key).or_default();
                    counts.0 += 1;
                }
                let mut once = std::collections::HashSet::new();
                for key in n.color_styles.values() {
                    if once.insert(key) {
                        let counts = a.entry(key).or_default();
                        counts.1 += 1;
                        if i == self.active {
                            counts.2 += 1;
                        }
                    }
                }
            }
        }
        json!(a
            .into_iter()
            .map(|(k, (links, layers, page))| (
                k.to_owned(),
                json!({ "links":links,"layers":layers,"page":page })
            ))
            .collect::<serde_json::Map<String, V>>())
    }
    pub fn set_style(&mut self, key: &str, name: &str, value: &str, new: bool) -> R<()> {
        let name = label(name, "");
        if !check_key(key) || name.is_empty() || !color(value) {
            return Err("Введи название и цвет в HEX");
        }
        if self
            .color_styles
            .iter()
            .any(|s| s.key != key && s.name.to_lowercase() == name.to_lowercase())
        {
            return Err("Стиль с таким названием уже есть");
        }
        let item = ColorStyle {
            key: key.into(),
            color: value.to_ascii_uppercase(),
            name,
        };
        if new {
            if self.color_styles.len() >= MAX_STYLES
                || self.color_styles.iter().any(|s| s.key == key)
            {
                return Err("Не удалось добавить стиль: предел 64 или номер уже используется");
            }
            self.color_styles.push(item);
        } else {
            let i = self.style_index(key)?;
            self.color_styles[i] = item;
        }
        let v = self.color_styles[self.style_index(key)?].color.clone();
        for p in &mut self.pages {
            for n in &mut p.nodes {
                for (field, binding) in &n.color_styles {
                    if binding == key {
                        n.style.insert(field.clone(), json!(v));
                    }
                }
            }
        }
        Ok(())
    }
    pub fn remove_style(&mut self, key: &str) -> R<()> {
        let i = self.style_index(key)?;
        self.color_styles.remove(i);
        for p in &mut self.pages {
            for n in &mut p.nodes {
                n.color_styles.retain(|_, s| s != key)
            }
        }
        Ok(())
    }
}
pub fn colors(styles: &[ColorStyle]) -> HashMap<&str, &str> {
    styles
        .iter()
        .map(|s| (s.key.as_str(), s.color.as_str()))
        .collect()
}
pub fn apply_values(n: &mut Node, colors: &HashMap<&str, &str>) {
    n.color_styles.retain(|field, key| {
        if let Some(c) = colors.get(key.as_str()) {
            n.style.insert(field.clone(), json!(c));
            true
        } else {
            false
        }
    });
}
