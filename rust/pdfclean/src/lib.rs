//! Clear metadata for Ghost Calligrapher, compiled to WebAssembly (web/pdfclean.wasm, loaded by web/metaclean.js).
//!
//! The browser hands over bytes with a small raw interface (no wasm-bindgen):
//! `pc_alloc(n)` gives a buffer the caller fills; `pc_clean`, `pc_scan` and `pc_jpeg` take their buffers back;
//! the answer is read from `pc_out_ptr()` / `pc_out_len()`: first `pc_note_len()` bytes of JSON (or an error
//! message), then the file bytes; `pc_out_clear()` lets it go.

pub mod clean;
pub mod jpeg;

use std::sync::Mutex;

static OUT: Mutex<(Vec<u8>, usize)> = Mutex::new((Vec::new(), 0));

fn answer(note: &str, bytes: &[u8]) {
    let mut out = OUT.lock().unwrap_or_else(|e| e.into_inner());
    out.0.clear();
    out.0.reserve(note.len() + bytes.len());
    out.0.extend_from_slice(note.as_bytes());
    out.0.extend_from_slice(bytes);
    out.1 = note.len();
}

/// Names of document-information entries to keep, one per line.
fn keep_list(keep: &[u8]) -> Vec<&[u8]> {
    keep.split(|&c| c == b'\n').filter(|k| !k.is_empty()).collect()
}

/// Clean a PDF (`flags` bit 0: write object streams). 0 = done (note: what was taken out), 1 = refused (note: why).
pub fn run_clean(pdf: &[u8], keep: &[u8], flags: u32) -> u32 {
    match clean::clean(pdf, &keep_list(keep), flags & 1 == 1) {
        Ok((bytes, found)) => {
            answer(&found.to_json(), &bytes);
            0
        }
        Err(e) => {
            answer(&e, &[]);
            1
        }
    }
}

/// What a PDF says about itself, unchanged. 0 = done (note: what was found), 1 = refused (note: why).
pub fn run_scan(pdf: &[u8], keep: &[u8]) -> u32 {
    match clean::scan(pdf, &keep_list(keep)) {
        Ok(found) => {
            answer(&found.to_json(), &[]);
            0
        }
        Err(e) => {
            answer(&e, &[]);
            1
        }
    }
}

/// A JPEG without its photo details. 1 = changed (the bytes follow an empty note), 0 = nothing to cut.
pub fn run_jpeg(photo: &[u8]) -> u32 {
    match jpeg::strip(photo) {
        Some(b) => {
            answer("", &b);
            1
        }
        None => {
            answer("", &[]);
            0
        }
    }
}

/// Takes back a buffer made by `pc_alloc`.
///
/// # Safety
/// `ptr` and `len` must come from one `pc_alloc(len)` call whose buffer has not been taken back yet.
unsafe fn take_buffer(ptr: *mut u8, len: usize) -> Box<[u8]> {
    // SAFETY: the caller promises ptr/len are a live Box<[u8]> leaked by pc_alloc, so rebuilding the box is sound
    unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) }
}

#[no_mangle]
pub extern "C" fn pc_alloc(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()).cast::<u8>()
}

/// # Safety
/// `ptr` and `len` must come from one `pc_alloc(len)` call whose buffer has not been taken back yet.
#[no_mangle]
pub unsafe extern "C" fn pc_free(ptr: *mut u8, len: usize) {
    // SAFETY: same contract as this function's
    drop(unsafe { take_buffer(ptr, len) });
}

/// # Safety
/// Both pointer/length pairs must come from `pc_alloc` and not have been taken back; this call takes them back.
#[no_mangle]
pub unsafe extern "C" fn pc_clean(pdf: *mut u8, pdf_len: usize, keep: *mut u8, keep_len: usize, flags: u32) -> u32 {
    // SAFETY: same contract as this function's
    let (pdf, keep) = unsafe { (take_buffer(pdf, pdf_len), take_buffer(keep, keep_len)) };
    run_clean(&pdf, &keep, flags)
}

/// # Safety
/// Both pointer/length pairs must come from `pc_alloc` and not have been taken back; this call takes them back.
#[no_mangle]
pub unsafe extern "C" fn pc_scan(pdf: *mut u8, pdf_len: usize, keep: *mut u8, keep_len: usize) -> u32 {
    // SAFETY: same contract as this function's
    let (pdf, keep) = unsafe { (take_buffer(pdf, pdf_len), take_buffer(keep, keep_len)) };
    run_scan(&pdf, &keep)
}

/// # Safety
/// `ptr` and `len` must come from `pc_alloc` and not have been taken back; this call takes it back.
#[no_mangle]
pub unsafe extern "C" fn pc_jpeg(ptr: *mut u8, len: usize) -> u32 {
    // SAFETY: same contract as this function's
    let photo = unsafe { take_buffer(ptr, len) };
    run_jpeg(&photo)
}

#[no_mangle]
pub extern "C" fn pc_out_ptr() -> *const u8 {
    OUT.lock().unwrap_or_else(|e| e.into_inner()).0.as_ptr()
}

#[no_mangle]
pub extern "C" fn pc_out_len() -> usize {
    OUT.lock().unwrap_or_else(|e| e.into_inner()).0.len()
}

#[no_mangle]
pub extern "C" fn pc_note_len() -> usize {
    OUT.lock().unwrap_or_else(|e| e.into_inner()).1
}

#[no_mangle]
pub extern "C" fn pc_out_clear() {
    *OUT.lock().unwrap_or_else(|e| e.into_inner()) = (Vec::new(), 0);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read_out() -> (String, Vec<u8>) {
        let out = OUT.lock().unwrap_or_else(|e| e.into_inner());
        (String::from_utf8_lossy(&out.0[..out.1]).into_owned(), out.0[out.1..].to_vec())
    }

    #[test]
    fn byte_interface_round_trip() {
        let mut jpg = vec![0xff, 0xd8, 0xff, 0xfe, 0, 6];
        jpg.extend(b"note");
        jpg.extend([0xff, 0xda, 0, 2, 0xff, 0xd9]);
        let p = pc_alloc(jpg.len());
        // SAFETY: p is a fresh pc_alloc buffer of jpg.len() bytes, written once and handed back once
        let changed = unsafe {
            std::ptr::copy_nonoverlapping(jpg.as_ptr(), p, jpg.len());
            pc_jpeg(p, jpg.len())
        };
        assert_eq!(changed, 1);
        assert_eq!(read_out().1, [0xff, 0xd8, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
        assert_eq!(run_clean(b"%PDF-broken", b"", 1), 1);
        assert!(read_out().0.starts_with("Error"));
        pc_out_clear();
        assert_eq!(pc_out_len(), 0);
    }
}
