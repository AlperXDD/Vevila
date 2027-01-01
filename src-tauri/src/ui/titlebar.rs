//! Native caption dragging and double-click on empty header areas.
use slint::{
    winit_030::{
        winit::raw_window_handle::{HasWindowHandle, RawWindowHandle},
        WinitWindowAccessor,
    },
    ComponentHandle,
};
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM},
    UI::{
        Input::KeyboardAndMouse::{GetCapture, ReleaseCapture, SetCapture},
        Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
        WindowsAndMessaging::*,
    },
};

pub(super) fn install(window: &slint::Window) {
    window.with_winit_window(|w| {
        if let Ok(RawWindowHandle::Win32(h)) = w.window_handle().map(|handle| handle.as_raw()) {
            // Same procedure and id make re-installation after tray restore idempotent.
            unsafe {
                SetWindowSubclass(h.hwnd.get() as HWND, Some(hit_test), 1, 0);
            }
        }
    });
}

#[derive(Clone, Copy)]
struct Drag {
    anchor: POINT,
    bounds: RECT,
    moving: bool,
}
thread_local! {
    static DRAG: std::cell::Cell<Option<Drag>> = const { std::cell::Cell::new(None) };
}

fn caption(x: i32, y: i32) -> bool {
    std::panic::catch_unwind(|| {
        super::with(|c| {
            let scale = c.w.window().scale_factor();
            c.w.invoke_title_hit(x as f32 / scale, y as f32 / scale)
        })
    })
    .ok()
    .flatten()
    .unwrap_or(false)
}

// The frameless winit window may consume a non-client drag. Capture the mouse
// until release so that the row under the pointer cannot receive the click.
unsafe extern "system" fn hit_test(
    hwnd: HWND,
    msg: u32,
    wp: WPARAM,
    lp: LPARAM,
    id: usize,
    _: usize,
) -> LRESULT {
    let mut rect: RECT = std::mem::zeroed();
    let mut cursor: POINT = std::mem::zeroed();
    match msg {
        WM_NCDESTROY => {
            DRAG.set(None);
            RemoveWindowSubclass(hwnd, Some(hit_test), id);
        }
        WM_NCHITTEST => {
            let result = DefSubclassProc(hwnd, msg, wp, lp);
            if result == HTCLIENT as isize && GetWindowRect(hwnd, &mut rect) != 0 {
                let x = lp as i16 as i32 - rect.left;
                let y = (lp >> 16) as i16 as i32 - rect.top;
                if caption(x, y) {
                    return HTCAPTION as isize;
                }
            }
            return result;
        }
        WM_NCLBUTTONDOWN if wp == HTCAPTION as usize => {
            if GetWindowRect(hwnd, &mut rect) != 0 && GetCursorPos(&mut cursor) != 0 {
                SetCapture(hwnd);
                if GetCapture() == hwnd {
                    DRAG.set(Some(Drag {
                        anchor: cursor,
                        bounds: rect,
                        moving: false,
                    }));
                    return 0;
                }
            }
        }
        WM_NCLBUTTONDBLCLK if wp == HTCAPTION as usize => {
            ShowWindow(
                hwnd,
                if IsZoomed(hwnd) != 0 {
                    SW_RESTORE
                } else {
                    SW_MAXIMIZE
                },
            );
            return 0;
        }
        WM_MOUSEMOVE if DRAG.get().is_some() && GetCapture() == hwnd => {
            if let Some(mut d) = DRAG.get() {
                if GetCursorPos(&mut cursor) == 0 {
                    return 0;
                }
                let dx = cursor.x - d.anchor.x;
                let dy = cursor.y - d.anchor.y;
                if !d.moving && dx.abs() < 4 && dy.abs() < 4 {
                    return 0;
                }
                if !d.moving && IsZoomed(hwnd) != 0 {
                    let ratio = (d.anchor.x - d.bounds.left) as f64
                        / (d.bounds.right - d.bounds.left).max(1) as f64;
                    ShowWindow(hwnd, SW_RESTORE);
                    if GetWindowRect(hwnd, &mut rect) == 0 {
                        return 0;
                    }
                    d.bounds.left =
                        d.anchor.x - (ratio * (rect.right - rect.left) as f64).round() as i32;
                }
                d.moving = true;
                DRAG.set(Some(d));
                SetWindowPos(
                    hwnd,
                    std::ptr::null_mut(),
                    d.bounds.left + dx,
                    d.bounds.top + dy,
                    0,
                    0,
                    SWP_NOZORDER | SWP_NOSIZE | SWP_NOACTIVATE,
                );
            }
            return 0;
        }
        WM_LBUTTONUP | WM_CANCELMODE if DRAG.take().is_some() => {
            if GetCapture() == hwnd {
                ReleaseCapture();
            }
            return 0;
        }
        WM_CAPTURECHANGED => DRAG.set(None),
        _ => {}
    }
    DefSubclassProc(hwnd, msg, wp, lp)
}
