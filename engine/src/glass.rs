//! Kroma's RGBA refraction stage.
//! SDF, circular bevel profile and light falloff adapted from src/glass.js of
//! @dazecoop/liquid-glass 0.1.3; © 2026 David Cooper, MIT (dist/licenses/liquid-glass.txt).
//! This is not the HTML mirroring or SVG runtime. We directly sample a plate
//! of the layers underneath, in the object's rotated coordinates. The plate
//! is prepared by the renderer with padding for the blur / displacement.
#[inline]
fn distance(x: f32, y: f32, hw: f32, hh: f32, r: f32, ell: bool) -> f32 {
    if ell {
        let dx = x / hw;
        let dy = y / hh;
        return ((dx * dx + dy * dy).sqrt() - 1.) * hw.min(hh);
    }
    let qx = x.abs() - hw + r;
    let qy = y.abs() - hh + r;
    let xx = qx.max(0.);
    let yy = qy.max(0.);
    (xx * xx + yy * yy).sqrt() + qx.max(qy).min(0.) - r
}
#[inline]
fn sample(src: &[u8], w: usize, h: usize, x: f32, y: f32, c: usize) -> f32 {
    let px = x.clamp(0., (w - 1) as f32);
    let py = y.clamp(0., (h - 1) as f32);
    let i = px as usize;
    let j = py as usize;
    let dx = px - i as f32;
    let dy = py - j as f32;
    let right = (i + 1).min(w - 1);
    let bot = (j + 1).min(h - 1);
    let top =
        src[(j * w + i) * 4 + c] as f32 * (1. - dx) + src[(j * w + right) * 4 + c] as f32 * dx;
    let bottom =
        src[(bot * w + i) * 4 + c] as f32 * (1. - dx) + src[(bot * w + right) * 4 + c] as f32 * dx;
    top + (bottom - top) * dy
}
#[allow(clippy::too_many_arguments)]
pub fn refract(
    src: &[u8],
    out: &mut Vec<u8>,
    w: usize,
    h: usize,
    pad: usize,
    radius: f32,
    edge: f32,
    power: f32,
    magnify: f32,
    shine: f32,
    dispersion: f32,
    light: f32,
    ell: bool,
) -> bool {
    if w == 0 || h == 0 || w > 8192 || h > 8192 || pad > 1024 || w * h > 5_000_000 {
        return false;
    }
    let ww = w + 2 * pad;
    let hh = h + 2 * pad;
    if src.len() != ww * hh * 4 {
        return false;
    }
    let hw = w as f32 * 0.5;
    let he = h as f32 * 0.5;
    let r = radius.min(hw).min(he).max(0.);
    let edge = edge.min(hw).min(he).max(1.);
    let (ly, lx) = light.to_radians().sin_cos();
    let arc = 0.94_f32;
    let arc_drop = 1. - (1. - arc * arc).sqrt();
    out.resize(w * h * 4, 0);
    let z = magnify.clamp(1., 2.5);
    let sdf = |x: f32, y: f32| distance(x, y, hw, he, r, ell);
    for y in 0..h {
        let py = y as f32 + 0.5 - he;
        for x in 0..w {
            let px = x as f32 + 0.5 - hw;
            let i = (y * w + x) * 4;
            let d = sdf(px, py);
            if d > 1. {
                out[i..i + 4].fill(0);
                continue;
            }
            let mut dx = 0.;
            let mut dy = 0.;
            let mut glint = 0.;
            if d > -edge {
                let k = (1. + d / edge).min(1.);
                let arc_pos = k * arc;
                let flex = (1. - (1. - arc_pos * arc_pos).sqrt()) / arc_drop * power;
                let nx = sdf(px + 0.5, py) - sdf(px - 0.5, py);
                let ny = sdf(px, py + 0.5) - sdf(px, py - 0.5);
                let len = (nx * nx + ny * ny).sqrt().max(1e-6);
                let face = (nx * lx + ny * ly) / len;
                dx = nx / len * flex;
                dy = ny / len * flex;
                let nz = (1. - k * k).sqrt();
                let spec = (k * face * 0.5 + nz * 0.8660254).max(0.).powi(48);
                let rim = k * k * k * (0.64 * face.max(0.) + 0.24 * (-face).max(0.));
                glint = ((rim
                    + 0.48 * (1. + d * 0.7).max(0.)
                    + 0.82 * spec
                    + 0.10 * (1. - nz).powi(3))
                    * shine)
                    .min(1.);
            }
            let cx = px / z + hw + pad as f32 - 0.5;
            let cy = py / z + he + pad as f32 - 0.5;
            let alpha = sample(src, ww, hh, cx - dx, cy - dy, 3) / 255.;
            let a = alpha + (1. - alpha) * glint;
            for c in 0..3 {
                let chroma = 1. + (1. - c as f32) * dispersion * 0.32;
                let val = sample(src, ww, hh, cx - dx * chroma, cy - dy * chroma, c);
                out[i + c] =
                    ((val * alpha * (1. - glint) + glint * 255.) / a.max(1e-6)).round() as u8;
            }
            out[i + 3] = (255. * a).round() as u8;
        }
    }
    true
}
