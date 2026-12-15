//! A JPEG without its EXIF / XMP (APP1: camera, GPS, dates), IPTC (APP13), other makers' notes and comments.
//! Kept: JFIF (APP0), the colour profile (APP2) and Adobe's colour flag (APP14), which change how the colours read.
//! Same rules, byte for byte, as `stripJpegMeta` in web/app.js (the JavaScript it replaces).

/// The photo without its details, or `None` when there is nothing to cut or the file is not a JPEG we can walk.
pub fn strip(b: &[u8]) -> Option<Vec<u8>> {
    if b.len() < 4 || b[0] != 0xff || b[1] != 0xd8 {
        return None;
    }
    let mut keep: Vec<&[u8]> = vec![&b[..2]];
    let (mut i, mut cut) = (2usize, false);
    while i + 4 <= b.len() {
        if b[i] != 0xff {
            return None;
        }
        let mk = b[i + 1];
        if mk == 0xff {
            i += 1; // fill byte
            continue;
        }
        if mk == 0xda || mk == 0xd9 {
            keep.push(&b[i..]); // start of the picture data: the rest as it is
            break;
        }
        if mk == 0x01 || (0xd0..=0xd7).contains(&mk) {
            keep.push(&b[i..i + 2]);
            i += 2;
            continue;
        }
        let len = (usize::from(b[i + 2]) << 8) | usize::from(b[i + 3]);
        if len < 2 || i + 2 + len > b.len() {
            return None;
        }
        let app = (0xe0..=0xef).contains(&mk);
        if mk == 0xfe || (app && mk != 0xe0 && mk != 0xe2 && mk != 0xee) {
            cut = true;
        } else {
            keep.push(&b[i..i + 2 + len]);
        }
        i += 2 + len;
    }
    cut.then(|| keep.concat())
}

#[cfg(test)]
mod tests {
    use super::strip;

    fn seg(mk: u8, body: &[u8]) -> Vec<u8> {
        let n = body.len() + 2;
        let mut s = vec![0xff, mk, (n >> 8) as u8, n as u8];
        s.extend_from_slice(body);
        s
    }

    #[test]
    fn drops_exif_and_comments_keeps_jfif_icc_adobe() {
        let mut j = vec![0xff, 0xd8];
        for s in
            [seg(0xe0, b"JFIF\0"), seg(0xe1, b"Exif\0\0GPS"), seg(0xe2, b"ICC_PROFILE"), seg(0xed, b"IPTC"), seg(0xee, b"Adobe"), seg(0xfe, b"note")]
        {
            j.extend(s);
        }
        j.extend([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]);
        let out = strip(&j).unwrap_or_default();
        let text = String::from_utf8_lossy(&out);
        assert!(text.contains("JFIF") && text.contains("ICC_PROFILE") && text.contains("Adobe"));
        assert!(!text.contains("Exif") && !text.contains("IPTC") && !text.contains("note"));
        assert!(out.ends_with(&[0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]));
    }

    #[test]
    fn nothing_to_cut_or_not_a_jpeg() {
        let mut j = vec![0xff, 0xd8];
        j.extend(seg(0xe0, b"JFIF\0"));
        j.extend([0xff, 0xda, 0, 2]);
        assert_eq!(strip(&j), None);
        assert_eq!(strip(b"\x89PNG\r\n\x1a\n"), None);
        assert_eq!(strip(&[0xff, 0xd8, 0xff, 0xe1, 0x40, 0x00]), None); // a segment longer than the file
    }
}
