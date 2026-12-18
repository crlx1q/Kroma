//! Layer symbols are local to one page. They store a fully resolved fallback,
//! so old readers, export, and deleted masters keep their appearance.
use crate::model::*;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

pub fn is_master(n: &Node) -> bool {
    n.style.get("symbolMaster") == Some(&Value::Bool(true))
}
pub fn source(n: &Node) -> Id {
    n.style.get("symbolOf").map(id).unwrap_or(0)
}
pub fn independent(k: &str) -> bool {
    matches!(k, "dst" | "layoutFree" | "flipX" | "flipY" | "opacity")
}
pub fn flatten(n: &mut Node) {
    n.style.remove("symbolOf");
    n.style.remove("symbolMaster");
}
pub fn resolve(p: &mut Page) {
    let requested: HashSet<Id> = p.nodes.iter().map(source).filter(|&id| id != 0).collect();
    if requested.is_empty() {
        return;
    }
    let sources: HashMap<Id, Node> = p
        .nodes
        .iter()
        .filter(|n| requested.contains(&n.id) && is_master(n) && !n.container())
        .map(|n| (n.id, n.clone()))
        .collect();
    for n in &mut p.nodes {
        let id = source(n);
        if id == 0 {
            continue;
        }
        if let Some(master) = sources.get(&id) {
            let own = n
                .style
                .iter()
                .filter(|(k, _)| independent(k))
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect::<Vec<_>>();
            n.kind = master.kind.clone();
            n.style = master
                .style
                .iter()
                .filter(|(k, _)| {
                    !independent(k) && k.as_str() != "symbolMaster" && k.as_str() != "symbolOf"
                })
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect();
            n.style.extend(own);
            n.style.insert("symbolOf".into(), json!(id));
            n.color_styles = master.color_styles.clone();
        } else {
            flatten(n);
        }
    }
}
