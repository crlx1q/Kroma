//! Parametric primitives → editable cubic paths in normalized local coordinates.
//! Preserves the layer's identity, z position and styling in a single undoable action.
use crate::model::{Node, R};
use serde_json::json;
use std::f64::consts::TAU;

fn vertex(x: f64, y: f64) -> [f64; 6] {
    [x, y, x, y, x, y]
}
impl Node {
    pub fn as_path(&mut self) -> R<()> {
        if self.style.get("glass").and_then(|v| v.as_bool()) == Some(true) {
            return Err("Сними эффект Liquid Glass перед преобразованием");
        }
        let k = 4. * (2_f64.sqrt() - 1.) / 3.;
        let p: Vec<[f64; 6]> = match self.kind.as_str() {
            "ellipse" => {
                let s = 0.5 * k;
                vec![
                    [0.5, 0., 0.5 - s, 0., 0.5 + s, 0.],
                    [1., 0.5, 1., 0.5 - s, 1., 0.5 + s],
                    [0.5, 1., 0.5 + s, 1., 0.5 - s, 1.],
                    [0., 0.5, 0., 0.5 + s, 0., 0.5 - s],
                ]
            }
            "polygon" | "star" => {
                let star = self.kind == "star";
                let count = (self.n("sides", 5.).round() as usize) * if star { 2 } else { 1 };
                (0..count)
                    .map(|i| {
                        let f = if star && i % 2 == 1 {
                            self.n("ratio", 45.) / 100.
                        } else {
                            1.
                        };
                        let (s, c) = (TAU * i as f64 / count as f64).sin_cos();
                        vertex(0.5 + 0.5 * f * s, 0.5 - 0.5 * f * c)
                    })
                    .collect()
            }
            "rect" => {
                let r = self.n("radius", 0.).min(0.5 * self.b.w.min(self.b.h));
                if r < 1e-5 {
                    vec![
                        vertex(0., 0.),
                        vertex(1., 0.),
                        vertex(1., 1.),
                        vertex(0., 1.),
                    ]
                } else {
                    let a = r / self.b.w;
                    let b = r / self.b.h;
                    let u = a * (1. - k);
                    let v = b * (1. - k);
                    let mut pts = vec![
                        [a, 0., u, 0., a, 0.],
                        [1. - a, 0., 1. - a, 0., 1. - u, 0.],
                        [1., b, 1., v, 1., b],
                        [1., 1. - b, 1., 1. - b, 1., 1. - v],
                        [1. - a, 1., 1. - u, 1., 1. - a, 1.],
                        [a, 1., a, 1., u, 1.],
                        [0., 1. - b, 0., 1. - v, 0., 1. - b],
                        [0., b, 0., b, 0., v],
                    ];
                    // A capsule can have two coincident end points at both ends.
                    for i in (0..4).rev() {
                        let j = i * 2;
                        if (pts[j][0] - pts[j + 1][0]).abs() + (pts[j][1] - pts[j + 1][1]).abs()
                            < 1e-9
                        {
                            let next = pts.remove(j + 1);
                            pts[j][4] = next[4];
                            pts[j][5] = next[5];
                        }
                    }
                    pts
                }
            }
            _ => return Err("Подходят прямоугольник, эллипс, звезда и многоугольник"),
        };
        self.kind = "path".into();
        self.style.insert("points".into(), json!(p));
        self.style.insert("closed".into(), json!(true));
        self.sanitize()
    }
}
