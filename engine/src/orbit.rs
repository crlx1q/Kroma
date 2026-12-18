//! A parametric series of projected ellipses following a twisted wire.
//! Both the viewport and the SVG writer consume exactly the same geometry.
use crate::model::{num, rr};
use serde_json::{json, Value as V};
use std::f64::consts::TAU;
pub fn rings(v: &V) -> V {
    let n = num(&v["density"], 210.).clamp(8., 512.) as usize;
    let k = num(&v["loops"], 3.).round().clamp(1., 10.);
    let phase = num(&v["phase"], 15.).to_radians();
    let fat = num(&v["fat"], 48.).clamp(1., 99.) / 100.;
    let mix = num(&v["mix"], 50.).clamp(0., 100.) / 100.;
    let r = 0.1 + fat * 0.74;
    let radii = |t: f64| {
        let b = 0.14 + mix * 0.64;
        let a = k * t;
        let x = (1. + b * a.cos()) * (2. * t + phase).cos();
        let y = (1. + b * a.cos()) * (2. * t + phase).sin();
        let z = 0.84 * a.sin();
        let tilt = (phase * 0.6 + 0.55).sin() * 0.64;
        let (s, c) = tilt.sin_cos();
        (x, y * c - z * s, y * s + z * c)
    };
    let mut out = vec![];
    let mut lo: [f64; 2] = [1e3, 1e3];
    let mut hi: [f64; 2] = [-1e3, -1e3];
    for i in 0..n {
        let t = TAU * (i as f64 / n as f64);
        let (x, y, z) = radii(t);
        let (x1, y1, z1) = radii(t + 0.001);
        let (x0, y0, z0) = radii(t - 0.001);
        let (dx, dy, dz) = (x1 - x0, y1 - y0, z1 - z0);
        let length = dx.hypot(dy).hypot(dz).max(1e-8);
        let a = dy.atan2(dx);
        // A finite rim keeps the projected wire continuous even at grazing angles.
        let rx = r * (0.053 + 0.947 * (dz / length).powi(2)).sqrt();
        let (s, c) = a.sin_cos();
        let w = (rx * c).hypot(r * s);
        let h = (rx * s).hypot(r * c);
        lo[0] = lo[0].min(x - w);
        lo[1] = lo[1].min(y - h);
        hi[0] = hi[0].max(x + w);
        hi[1] = hi[1].max(y + h);
        out.push([x, y, rx, r, a, z, t]);
    }
    out.sort_by(|a, b| a[5].total_cmp(&b[5]));
    for p in &mut out {
        p[0] -= lo[0];
        p[1] -= lo[1];
        for q in p {
            *q = (*q * 100000.).round() / 100000.
        }
    }
    json!({"w":rr(hi[0]-lo[0]),"h":rr(hi[1]-lo[1]),"rings":out})
}
