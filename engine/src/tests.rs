use super::*;
fn run(e: &mut Engine, v: Value) -> Value {
    let a = e.run(&v);
    assert!(a.get("error").is_none(), "{a}");
    a
}
fn setup() -> Engine {
    let mut e = Engine::default();
    run(
        &mut e,
        json!({"op":"open","doc":{"name":"Пример","pages":[{"nodes":[{"id":1,"kind":"frame","x":50,"y":40,"w":300,"h":400,"fill":"#FFFFFF"},{"id":2,"parent":1,"x":80,"y":60,"w":30,"h":20,"fill":"#2034FF"},{"id":3,"parent":1,"kind":"text","text":"Мир","x":160,"y":75,"w":100,"h":30}]}]},"sel":[2,3]}),
    );
    e
}
#[test]
fn roundtrip() {
    let mut e = setup();
    let d = run(&mut e, json!({"op":"save"}));
    assert_eq!(d["pages"][0]["nodes"][1]["fill"], "#2034FF");
    assert_eq!(d["pages"][0]["nodes"][2]["text"], "Мир");
    run(&mut e, json!({"op":"open","doc":d}));
    assert_eq!(run(&mut e, json!({"op":"save"})), d)
}
#[test]
fn group_gesture_history() {
    let mut e = setup();
    let v = run(&mut e, json!({"op":"group"}));
    assert_eq!(v["box"]["w"], 180.);
    assert_eq!(v["page"]["nodes"][1]["kind"], "group");
    run(&mut e, json!({"op":"begin","label":"Движение"}));
    for x in 81..100 {
        run(&mut e, json!({"op":"transform","x":x}));
    }
    let v = run(&mut e, json!({"op":"commit"}));
    assert_eq!(v["page"]["nodes"][2]["x"], 99.);
    assert_eq!(v["page"]["nodes"][3]["x"], 179.);
    let v = run(&mut e, json!({"op":"undo"}));
    assert_eq!(v["page"]["nodes"][2]["x"], 80.);
    assert_eq!(v["history"].as_array().unwrap().len(), 1);
    let v = run(&mut e, json!({"op":"redo"}));
    assert_eq!(v["box"]["x"], 99.);
    let v = run(&mut e, json!({"op":"ungroup"}));
    assert_eq!(v["sel"], json!([2, 3]));
}
#[test]
fn atomicity_and_lock() {
    let mut e = setup();
    run(&mut e, json!({"op":"select","ids":[1]}));
    let original = e.state.doc.clone();
    let v = e.run(&json!({"op":"reparent","mode":"inside","target":2}));
    assert!(v.get("error").is_some());
    assert_eq!(e.state.doc, original);
    run(&mut e, json!({"op":"patch","props":{"locked":true}}));
    run(&mut e, json!({"op":"select","ids":[2,3]}));
    run(&mut e, json!({"op":"delete"}));
    assert_eq!(e.state.page().nodes.len(), 3);
    let hits = run(&mut e, json!({"op":"hit","x":90,"y":68}));
    assert_eq!(hits, json!([]))
}
#[test]
fn snap_and_clip() {
    let mut e = setup();
    let r = run(
        &mut e,
        json!({"op":"snap","exclude":[2],"x":49,"y":41,"w":10,"h":10}),
    );
    assert_eq!(r["dx"], 1.);
    assert_eq!(r["dy"], -1.);
    let hits = run(&mut e, json!({"op":"hit","x":90,"y":68}));
    assert_eq!(hits, json!([2, 1]));
    run(&mut e, json!({"op":"select","ids":[2]}));
    run(&mut e, json!({"op":"transform","x":400}));
    assert_eq!(run(&mut e, json!({"op":"hit","x":401,"y":61})), json!([]))
}
#[test]
fn pages_clipboard() {
    let mut e = setup();
    let copied = run(&mut e, json!({"op":"copy"}));
    run(&mut e, json!({"op":"pageAdd"}));
    let v = run(&mut e, json!({"op":"insert","nodes":copied,"parent":0}));
    assert_eq!(v["sel"], json!([1, 2]));
    assert_eq!(v["page"]["nodes"][0]["parent"], 0);
    let v = run(&mut e, json!({"op":"undo","steps":2}));
    assert_eq!(v["pages"].as_array().unwrap().len(), 1)
}
#[test]
fn layout_and_z() {
    let mut e = setup();
    let v = run(&mut e, json!({"op":"group","props":{"layout":"h","gap":8}}));
    assert_eq!(v["page"]["nodes"][3]["x"], 118.);
    run(&mut e, json!({"op":"select","ids":[2]}));
    let v = run(&mut e, json!({"op":"order","dir":"front"}));
    assert_eq!(v["page"]["nodes"][3]["id"], 2);
    assert_eq!(v["page"]["nodes"][3]["x"], 188.)
}
#[test]
fn lens_displaces_pixels() {
    let mut src = vec![];
    for _ in 0..80 {
        for x in 0..100 {
            src.extend([x * 2, 0, 0, 255])
        }
    }
    let mut out = vec![];
    assert!(glass::refract(
        &src, &mut out, 100, 80, 0, 10., 12., 12., 1., 0., 0., 0., false
    ));
    assert_eq!(out[(40 * 100 + 50) * 4], 100);
    assert!(out[(40 * 100 + 1) * 4] > 8);
    assert_eq!(out[3], 0)
}
#[test]
fn bad_data() {
    let mut e = setup();
    let d = e.state.doc.clone();
    assert!(e
        .run(&json!({"op":"open","doc":{"pages":[{"nodes":[{"id":1,"kind":"group","parent":1}]}]}}))
        .get("error")
        .is_some());
    assert_eq!(d, e.state.doc)
}

#[test]
fn converted_paths_are_editable_and_reversible() {
    let mut e = setup();
    run(&mut e, json!({"op":"select","ids":[2]}));
    run(&mut e, json!({"op":"patch","props":{"radius":10}}));
    let p = run(&mut e, json!({"op":"convert"}));
    assert_eq!(p["page"]["nodes"][1]["kind"], "path");
    assert_eq!(p["page"]["nodes"][1]["points"].as_array().unwrap().len(), 6);
    let p = run(&mut e, json!({"op":"undo"}));
    assert_eq!(p["page"]["nodes"][1]["kind"], "rect");
    for (kind, n) in [("ellipse", 4), ("star", 10), ("polygon", 5)] {
        run(&mut e, json!({"op":"insert","nodes":[{"kind":kind}]}));
        let _ = run(&mut e, json!({"op":"convert"}));
        assert_eq!(
            e.state.page().nodes.last().unwrap().style["points"]
                .as_array()
                .unwrap()
                .len(),
            n
        );
    }
}
#[test]
fn mirror_group_twice_and_nested_layout() {
    for layout in ["off", "h"] {
        let mut e = setup();
        let original = run(&mut e, json!({"op":"group","props":{"layout":layout}}));
        let width = original["box"]["w"].as_f64().unwrap();
        let x = original["box"]["x"].as_f64().unwrap();
        let p = run(&mut e, json!({"op":"mirror","axis":"x"}));
        assert_eq!(p["page"]["nodes"][2]["x"], x + width - 30.);
        assert_eq!(p["page"]["nodes"][2]["flipX"], true);
        let q = run(&mut e, json!({"op":"mirror","axis":"x"}));
        assert_eq!(q["page"]["nodes"][2]["x"], x);
        assert_eq!(q["page"]["nodes"][2]["flipX"], false);
    }
}

#[test]
fn advanced_wrap_hug_padding_and_floating_child() {
    let mut e = Engine::default();
    let d = json!({"pages":[{"nodes":[
        {"id":1,"name":"Stack","kind":"frame","x":0,"y":0,"w":300,"h":200,
         "layout":"h","gap":8,"padL":16,"padT":12,"padR":14,"padB":18,
         "layoutWrap":true,"lineGap":6,"layoutAlign":"center","justify":"between","hugH":true},
        {"id":2,"parent":1,"w":100,"h":20},
        {"id":3,"parent":1,"w":120,"h":40},
        {"id":4,"parent":1,"w":85,"h":18},
        {"id":5,"parent":1,"w":1000,"h":1000,"hidden":true},
        {"id":6,"parent":1,"x":260,"y":3,"w":35,"h":14,"layoutFree":true}
    ]}]});
    run(&mut e, json!({"op":"open","doc":d,"sel":[1]}));
    let p = e.state.page();
    assert_eq!(p.node(1).unwrap().b.h, 94.);
    assert_eq!(p.node(2).unwrap().b.x, 16.);
    assert_eq!(p.node(2).unwrap().b.y, 22.);
    assert_eq!(p.node(3).unwrap().b.x, 166.);
    assert_eq!(p.node(4).unwrap().b.y, 58.);
    assert_eq!(p.node(6).unwrap().b.x, 260.);
    let reshape = run(&mut e, json!({"op":"transform","w":400.}));
    assert_eq!(reshape["box"]["h"], 70.);
    assert_eq!(e.state.page().node(4).unwrap().b.y, 23.);
    run(&mut e, json!({"op":"transform","h":130.}));
    assert!(e.state.page().node(1).unwrap().style["hugH"] == false);
    let rev = run(&mut e, json!({"op":"undo"}));
    assert_eq!(rev["box"]["h"], 70.);
    let rev = run(&mut e, json!({"op":"undo"}));
    assert_eq!(rev["box"]["h"], 94.);
}
#[test]
fn layout_shortcut_orders_visually_and_keeps_old_page_encoding() {
    let mut e = Engine::default();
    let d = json!({"pages":[{"nodes":[
        {"id":1,"kind":"rect","x":300,"y":100,"w":120,"h":50},
        {"id":2,"kind":"rect","x":100,"y":100,"w":100,"h":40}
    ]}]});
    run(&mut e, json!({"op":"open","doc":d,"sel":[1,2]}));
    let scene = run(&mut e, json!({"op":"autoLayout"}));
    assert_eq!(scene["page"]["nodes"][0]["kind"], "frame");
    assert_eq!(scene["page"]["nodes"][0]["layout"], "h");
    assert_eq!(scene["page"]["nodes"][1]["id"], 2);
    assert_eq!(scene["page"]["nodes"][0]["w"], 256.);
    assert_eq!(scene["page"]["nodes"][1]["x"], 112.);
    run(&mut e, json!({"op":"select","ids":[2]}));
    run(&mut e, json!({"op":"transform","w":130.}));
    assert_eq!(e.state.page().nodes[0].b.w, 286.);
    let project = run(&mut e, json!({"op":"save"}));
    run(&mut e, json!({"op":"open","doc":project.clone()}));
    assert_eq!(run(&mut e, json!({"op":"save"})), project);
}
#[test]
fn layout_keeps_rotated_nested_spacing_and_anchor() {
    let mut e = Engine::default();
    let d = json!({"pages":[{"nodes":[
        {"id":1,"kind":"frame","x":10,"y":20,"w":90,"h":200,"angle":90,
         "layout":"v","pad":10,"gap":7,"hugH":true,"layoutAlign":"center"},
        {"id":2,"parent":1,"kind":"frame","angle":90,"w":26,"h":30,"layout":"h","layoutAlign":"center","hugW":true},
        {"id":3,"parent":2,"angle":90,"w":26,"h":14},
        {"id":4,"parent":1,"angle":90,"w":30,"h":40}
    ]}]});
    run(&mut e, json!({"op":"open","doc":d,"sel":[1]}));
    let p = e.state.page();
    assert_eq!(p.node(1).unwrap().b.h, 97.);
    assert_eq!(p.node(1).unwrap().b.x, 61.5);
    assert_eq!(p.node(1).unwrap().b.cy(), 120.);
    let first = p.node(2).unwrap();
    let inner = p.node(3).unwrap();
    assert_eq!(first.b.cx(), 130.);
    assert_eq!(inner.b.cx(), 130.);
    assert_eq!(first.b.cy(), 120.);
    assert_eq!(inner.b.cy(), 120.);
    assert_eq!(p.node(4).unwrap().b.cx(), 88.);
    let original = run(&mut e, json!({"op":"save"}));
    for _ in 0..25 {
        run(&mut e, json!({"op":"open","doc":original.clone()}));
        assert_eq!(run(&mut e, json!({"op":"save"})), original);
    }
}
const PAINT_KEY: &str = "baaabbbcccdddeee0001112223334445";
#[test]
fn linked_paint_history_across_pages_and_manual_detach() {
    let mut e = setup();
    run(&mut e, json!({"op":"select","ids":[2]}));
    run(
        &mut e,
        json!({"op":"styleCreate","key":PAINT_KEY,"name":"Акцент","color":"#123456","field":"fill"}),
    );
    assert_eq!(e.state.page().node(2).unwrap().style["fill"], "#123456");
    let copied = run(&mut e, json!({"op":"copy"}));
    run(&mut e, json!({"op":"pageAdd"}));
    run(&mut e, json!({"op":"insert","nodes":copied,"parent":0}));
    run(&mut e, json!({"op":"patch","props":{"locked":true}}));
    let counts = run(&mut e, json!({"op":"styleUsage"}));
    assert_eq!(counts[PAINT_KEY]["layers"], 2);
    assert_eq!(counts[PAINT_KEY]["page"], 1);
    run(
        &mut e,
        json!({"op":"styleEdit","key":PAINT_KEY,"name":"Мята","color":"#02ab91"}),
    );
    assert_eq!(
        e.state.doc.pages[0].node(2).unwrap().style["fill"],
        "#02AB91"
    );
    assert_eq!(e.state.page().node(1).unwrap().style["fill"], "#02AB91");
    run(&mut e, json!({"op":"undo"}));
    assert_eq!(e.state.page().node(1).unwrap().style["fill"], "#123456");
    run(&mut e, json!({"op":"redo"}));
    run(&mut e, json!({"op":"switch","index":0}));
    run(&mut e, json!({"op":"styleSelect","key":PAINT_KEY}));
    assert_eq!(e.state.selection, vec![2]);
    run(&mut e, json!({"op":"patch","props":{"fill":"#483141"}}));
    assert!(e.state.page().node(2).unwrap().color_styles.is_empty());
    run(&mut e, json!({"op":"styleDelete","key":PAINT_KEY}));
    assert!(e.state.doc.color_styles.is_empty());
    assert_eq!(
        e.state.doc.pages[1].node(1).unwrap().style["fill"],
        "#02AB91"
    );
    run(&mut e, json!({"op":"undo"}));
    assert_eq!(
        e.state.doc.pages[1].node(1).unwrap().color_styles["fill"],
        PAINT_KEY
    );
}
#[test]
fn style_validation_and_clipboard_without_project_palette() {
    let mut e = setup();
    run(&mut e, json!({"op":"select","ids":[2]}));
    let base = e.state.doc.clone();
    assert!(e.run(&json!({"op":"styleCreate","key":PAINT_KEY,"name":"A","color":"#00CCAA","field":"__proto__"})).get("error").is_some());
    assert_eq!(e.state.doc, base);
    run(
        &mut e,
        json!({"op":"styleCreate","key":PAINT_KEY,"name":"Цвет","color":"#00CCAA","field":"fill"}),
    );
    assert!(e.run(&json!({"op":"styleCreate","key":"aaabbbcccdddeee00011122233344456","name":"цВЕТ","color":"#FFFFFF"})).get("error").is_some());
    let copied = run(&mut e, json!({"op":"copy"}));
    let old = run(&mut e, json!({"op":"save"}));
    let mut changed = old.clone();
    changed["pages"][0]["nodes"][1]["fill"] = json!("#FFFFFF");
    run(&mut e, json!({"op":"open","doc":changed}));
    assert_eq!(run(&mut e, json!({"op":"save"})), old);
    run(&mut e, json!({"op":"open","doc":{}}));
    run(&mut e, json!({"op":"insert","nodes":copied,"parent":0}));
    assert!(e.state.page().node(1).unwrap().color_styles.is_empty());
    assert_eq!(e.state.page().node(1).unwrap().style["fill"], "#00CCAA");
}

#[test]
fn symbol_live_geometry_undo() {
    let mut e = setup();
    run(&mut e, json!({"op":"select","ids":[3]}));
    run(&mut e, json!({"op":"symbolMake"}));
    let s = run(&mut e, json!({"op":"symbolInsert","id":3,"dx":12,"dy":34}));
    let id = s["sel"][0].as_u64().unwrap();
    run(&mut e, json!({"op":"patch","props":{"opacity":56,"dst":1}}));
    let before = run(&mut e, json!({"op":"save"}));
    run(
        &mut e,
        json!({"op":"patch","id":3,"props":{"text":"Надпись","fill":"#341234"}}),
    );
    let d = run(&mut e, json!({"op":"save"}));
    let n = d["pages"][0]["nodes"]
        .as_array()
        .unwrap()
        .iter()
        .find(|n| n["id"] == id)
        .unwrap();
    assert_eq!(n["text"], "Надпись");
    assert_eq!(n["fill"], "#341234");
    assert_eq!(n["opacity"], 56.);
    assert_eq!(n["dst"], 1);
    assert_eq!(n["x"], 172.);
    assert_eq!(n["y"], 109.);
    assert_eq!(n["symbolOf"], 3);
    run(&mut e, json!({"op":"undo"}));
    assert_eq!(run(&mut e, json!({"op":"save"})), before);
    run(&mut e, json!({"op":"redo"}));
    assert_eq!(run(&mut e, json!({"op":"save"})), d);
    run(&mut e, json!({"op":"open","doc":d}));
    assert_eq!(run(&mut e, json!({"op":"save"})), d);
    run(&mut e, json!({"op":"select","ids":[id]}));
    assert!(e.run(&json!({"op":"patch","props":{"text":"local"}}))["error"].is_string());
    run(&mut e, json!({"op":"symbolDetach"}));
    run(
        &mut e,
        json!({"op":"patch","id":3,"props":{"text":"только оригинал"}}),
    );
    assert_eq!(e.state.page().node(id as u32).unwrap().s("text"), "Надпись");
}
#[test]
fn symbol_page_boundaries_and_deletion_keep_fallback() {
    let mut e = setup();
    run(&mut e, json!({"op":"select","ids":[2]}));
    run(&mut e, json!({"op":"symbolMake"}));
    run(&mut e, json!({"op":"symbolInsert","id":2}));
    let copy = run(&mut e, json!({"op":"copy"}));
    run(&mut e, json!({"op":"pageCopy"}));
    run(
        &mut e,
        json!({"op":"patch","id":2,"props":{"fill":"#FF00FF"}}),
    );
    assert_eq!(e.state.doc.pages[1].node(4).unwrap().s("fill"), "#FF00FF");
    assert_eq!(e.state.doc.pages[0].node(4).unwrap().s("fill"), "#2034FF");
    let inserted = run(&mut e, json!({"op":"insert","nodes":copy}));
    let new = inserted["sel"][0].as_u64().unwrap() as u32;
    assert_eq!(crate::symbol::source(e.state.page().node(new).unwrap()), 0);
    run(&mut e, json!({"op":"select","ids":[2]}));
    run(&mut e, json!({"op":"delete"}));
    let flat = e.state.page().node(4).unwrap();
    assert_eq!(crate::symbol::source(flat), 0);
    assert_eq!(flat.s("fill"), "#FF00FF");
    run(&mut e, json!({"op":"undo"}));
    assert_eq!(crate::symbol::source(e.state.page().node(4).unwrap()), 2);
}
