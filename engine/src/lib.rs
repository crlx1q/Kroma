mod symbol;
mod color_style;
mod editor;
mod geometry;
mod glass;
mod layout;
mod model;
mod orbit;
use editor::Engine;
use serde_json::{json, Value};
use std::cell::RefCell;

thread_local! {
 static ENGINE:RefCell<Engine>=RefCell::new(Engine::default());
 static IN:RefCell<Vec<u8>>=const{RefCell::new(Vec::new())};
 static OUT:RefCell<Vec<u8>>=const{RefCell::new(Vec::new())};
}
/// The JS bridge copies input only after alloc() returns, and copies output
/// before the next call. No host pointers or unsafe memory dereferences in Rust.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    IN.with(|b| {
        let mut a = b.borrow_mut();
        a.resize(len.min(64 * 1024 * 1024), 0);
        a.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn size() -> usize {
    OUT.with(|a| a.borrow().len())
}
#[no_mangle]
pub extern "C" fn run() -> *const u8 {
    let parsed = IN.with(|input| serde_json::from_slice::<Value>(&input.borrow()));
    let v = match parsed {
        Ok(a) => {
            if a["op"] == "orbit" {
                orbit::rings(&a)
            } else {
                ENGINE.with(|e| e.borrow_mut().run(&a))
            }
        }
        Err(_) => json!({"error":"Неверный JSON"}),
    };
    OUT.with(|out| {
        let mut w = out.borrow_mut();
        w.clear();
        if serde_json::to_writer(&mut *w, &v).is_err() {
            w.clear();
            w.extend_from_slice(b"{}")
        };
        w.as_ptr()
    })
}
#[no_mangle]
pub extern "C" fn lens(
    w: usize,
    h: usize,
    pad: usize,
    radius: f32,
    edge: f32,
    power: f32,
    z: f32,
    shine: f32,
    dispersion: f32,
    light: f32,
    ell: i32,
) -> *const u8 {
    IN.with(|src| {
        OUT.with(|dst| {
            let mut buf = dst.borrow_mut();
            if !glass::refract(
                &src.borrow(),
                &mut buf,
                w,
                h,
                pad,
                radius,
                edge,
                power,
                z,
                shine,
                dispersion,
                light,
                ell != 0,
            ) {
                buf.clear()
            }
            buf.as_ptr()
        })
    })
}
#[cfg(test)]
mod tests;
