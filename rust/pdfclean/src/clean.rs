//! Clear metadata from a PDF: everything but the pages. The same rules as `clearPdfMeta` in web/app.js, which ran on
//! pdf-lib's objects before saving; this runs on the saved bytes, so it also cleans any PDF opened in the PDF tools.
//!
//! Taken out: the document-information entries (program, author, title, dates), XMP, the file ID, private program
//! data (PieceInfo), page thumbnails (they can show a page before it was edited), page and comment dates, comment
//! author names, photo details inside JPEG pictures, and objects nothing uses any more (removed pages' leftovers).
//! Kept: the pages, pictures, words, links, bookmarks, form fields and their names, and the document-information
//! entries the caller names (the signing record, and PDF details typed in the download panel).

use std::collections::HashSet;

use lopdf::{Dictionary, Document, Object, ObjectId, SaveOptions};

/// What a PDF says about itself (found by `scan`, or taken out by `clean`).
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Found {
    /// document-information entries, as (name, value shown as text)
    pub info: Vec<(String, String)>,
    pub xmp: usize,
    pub private: usize,
    pub dates: usize,
    pub thumbs: usize,
    pub authors: usize,
    pub photos: usize,
    pub unused: usize,
    pub file_id: bool,
}

impl Found {
    pub fn to_json(&self) -> String {
        let info: Vec<String> = self.info.iter().map(|(k, v)| format!("[{},{}]", json_str(k), json_str(v))).collect();
        format!(
            r#"{{"info":[{}],"xmp":{},"private":{},"dates":{},"thumbs":{},"authors":{},"photos":{},"unused":{},"fileId":{}}}"#,
            info.join(","),
            self.xmp,
            self.private,
            self.dates,
            self.thumbs,
            self.authors,
            self.photos,
            self.unused,
            self.file_id
        )
    }
}

/// What `scan` finds, without changing anything. `keep` names document-information entries that would stay.
pub fn scan(bytes: &[u8], keep: &[&[u8]]) -> Result<Found, String> {
    let mut doc = load(bytes)?;
    Ok(tidy(&mut doc, keep, false))
}

/// The PDF without its metadata, and what was taken out. `object_streams` writes the compact file structure
/// (object and cross-reference streams), as pdf-lib's `useObjectStreams` does.
pub fn clean(bytes: &[u8], keep: &[&[u8]], object_streams: bool) -> Result<(Vec<u8>, Found), String> {
    let mut doc = load(bytes)?;
    let found = tidy(&mut doc, keep, true);
    let mut out = Vec::with_capacity(bytes.len());
    let saved = if object_streams {
        // lopdf's builder leaves object streams uncompressed unless given a level (9: its best)
        let opts = SaveOptions::builder().use_object_streams(true).use_xref_streams(true).compression_level(9).build();
        doc.save_with_options(&mut out, opts)
    } else {
        doc.save_to(&mut out)
    };
    saved.map_err(|e| format!("Error: could not write the PDF ({e})"))?;
    Ok((out, found))
}

fn load(bytes: &[u8]) -> Result<Document, String> {
    let doc = Document::load_mem(bytes).map_err(|e| format!("Error: not a PDF this can read ({e})"))?;
    // lopdf opens a locked PDF that needs no password by decrypting it; saving that would unlock the file
    if doc.encryption_state.is_some() || doc.trailer.has(b"Encrypt") {
        return Err("Locked: unlock the PDF first".into());
    }
    Ok(doc)
}

fn name_of<'a>(d: &'a Dictionary, key: &[u8]) -> Option<&'a [u8]> {
    d.get(key).ok().and_then(|o| o.as_name().ok())
}

fn take(d: &mut Dictionary, key: &[u8], apply: bool) -> usize {
    match (d.has(key), apply) {
        (false, _) => 0,
        (true, true) => usize::from(d.remove(key).is_some()),
        (true, false) => 1,
    }
}

/// One pass over the document: count, and when `apply`, take out.
fn tidy(doc: &mut Document, keep: &[&[u8]], apply: bool) -> Found {
    let mut f = Found { file_id: doc.trailer.has(b"ID"), ..Found::default() };
    if apply {
        doc.trailer.remove(b"ID");
    }
    let info_ref = doc.trailer.get(b"Info").ok().and_then(|o| o.as_reference().ok());
    let info = match info_ref {
        Some(id) => doc.objects.get_mut(&id).and_then(|o| o.as_dict_mut().ok()),
        None => doc.trailer.get_mut(b"Info").ok().and_then(|o| o.as_dict_mut().ok()),
    };
    if let Some(info) = info {
        let gone: Vec<Vec<u8>> = info.iter().map(|(k, _)| k.clone()).filter(|k| !keep.contains(&k.as_slice())).collect();
        for k in gone {
            let shown = info.get(&k).map(text_of).unwrap_or_default();
            f.info.push((String::from_utf8_lossy(&k).into_owned(), shown));
            if apply {
                info.remove(&k);
            }
        }
    }
    for obj in doc.objects.values_mut() {
        let (d, stream) = match obj {
            Object::Dictionary(d) => (d, None),
            Object::Stream(s) => (&mut s.dict, Some(&mut s.content)),
            _ => continue,
        };
        f.xmp += take(d, b"Metadata", apply);
        f.private += take(d, b"PieceInfo", apply);
        f.dates += take(d, b"LastModified", apply);
        let (ty, sub) = (name_of(d, b"Type").map(<[u8]>::to_vec), d.get(b"Subtype").ok().map(|o| o.as_name().unwrap_or(b"?").to_vec()));
        if ty.as_deref() == Some(b"Page") {
            f.thumbs += take(d, b"Thumb", apply);
        }
        // a comment or form field on a page
        if ty.as_deref() == Some(b"Annot") || (sub.is_some() && d.has(b"Rect") && ty.as_deref() != Some(b"XObject")) {
            f.dates += take(d, b"M", apply) + take(d, b"CreationDate", apply);
            if sub.as_deref() != Some(b"Widget") {
                f.authors += take(d, b"T", apply); // a comment's author (a form field's /T is its name, which stays)
            }
        }
        if let Some(content) = stream {
            if sub.as_deref() == Some(b"Image") && name_of(d, b"Filter") == Some(b"DCTDecode") {
                if let Some(b) = crate::jpeg::strip(content) {
                    f.photos += 1;
                    if apply {
                        d.set("Length", b.len() as i64);
                        *content = b;
                    }
                }
            }
        }
    }
    let reached = reachable(doc);
    if !reached.is_empty() {
        let unused: Vec<ObjectId> = doc.objects.keys().filter(|id| !reached.contains(id)).copied().collect();
        for id in unused {
            // the old file's object and cross-reference streams are its structure, not content: not counted
            let structure = matches!(doc.objects.get(&id), Some(Object::Stream(s)) if matches!(name_of(&s.dict, b"Type"), Some(b"ObjStm" | b"XRef")));
            f.unused += usize::from(!structure);
            if apply {
                doc.objects.remove(&id);
            }
        }
    }
    f
}

/// Every object the document still reaches from its catalog and document information.
fn reachable(doc: &Document) -> HashSet<ObjectId> {
    let mut seen = HashSet::new();
    let mut stack: Vec<&Object> = [b"Root".as_slice(), b"Info", b"Encrypt"].iter().filter_map(|k| doc.trailer.get(k).ok()).collect();
    while let Some(o) = stack.pop() {
        match o {
            Object::Reference(id) => {
                if seen.insert(*id) {
                    if let Some(v) = doc.objects.get(id) {
                        stack.push(v);
                    }
                }
            }
            Object::Dictionary(d) => stack.extend(d.iter().map(|(_, v)| v)),
            Object::Array(a) => stack.extend(a.iter()),
            Object::Stream(s) => stack.extend(s.dict.iter().map(|(_, v)| v)),
            _ => {}
        }
    }
    seen
}

/// A document-information value as readable text (PDF text strings are UTF-16 with a byte-order mark, or Latin-1).
fn text_of(o: &Object) -> String {
    let s = match o {
        Object::String(b, _) if b.starts_with(&[0xfe, 0xff]) => {
            let units: Vec<u16> = b[2..].as_chunks::<2>().0.iter().map(|&c| u16::from_be_bytes(c)).collect();
            String::from_utf16_lossy(&units)
        }
        Object::String(b, _) if b.starts_with(&[0xef, 0xbb, 0xbf]) => String::from_utf8_lossy(&b[3..]).into_owned(),
        Object::String(b, _) => b.iter().map(|&c| char::from(c)).collect(),
        Object::Name(n) => format!("/{}", String::from_utf8_lossy(n)),
        Object::Integer(i) => i.to_string(),
        Object::Real(r) => r.to_string(),
        Object::Boolean(v) => v.to_string(),
        Object::Null => String::new(),
        _ => "(more data)".into(),
    };
    let s: String = s.chars().filter(|c| !c.is_control()).collect();
    if s.chars().count() > 200 {
        s.chars().take(200).chain(std::iter::once('…')).collect()
    } else {
        s
    }
}

fn json_str(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::{dictionary, Stream, StringFormat};

    /// A sample PDF full of hidden details (sample data only).
    fn sample() -> Vec<u8> {
        let mut doc = Document::with_version("1.7");
        let pages_id = doc.new_object_id();
        let content = doc.add_object(Stream::new(dictionary! {}, b"BT /F1 24 Tf 72 700 Td (SAMPLE PAGE 1) Tj ET".to_vec()));
        let exif = {
            let mut j = vec![0xff, 0xd8, 0xff, 0xe1, 0, 8];
            j.extend(b"Exif\0\0");
            j.extend([0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9]);
            j
        };
        let photo = doc.add_object(Stream::new(
            dictionary! { "Type" => "XObject", "Subtype" => "Image", "Filter" => "DCTDecode", "Width" => 1, "Height" => 1 },
            exif,
        ));
        let thumb = doc.add_object(Stream::new(dictionary! { "Width" => 1, "Height" => 1 }, b"THUMB".to_vec()));
        let note = doc.add_object(dictionary! {
            "Type" => "Annot", "Subtype" => "Text", "Rect" => vec![1.into(), 1.into(), 2.into(), 2.into()],
            "T" => Object::string_literal("COMMENT-AUTHOR-SAMPLE"), "M" => Object::string_literal("D:20200101"), "CreationDate" => Object::string_literal("D:20200101"),
        });
        let field = doc.add_object(dictionary! { "Type" => "Annot", "Subtype" => "Widget", "Rect" => vec![1.into(), 1.into(), 2.into(), 2.into()], "T" => Object::string_literal("sample_field"), "FT" => "Tx" });
        let page = doc.add_object(dictionary! {
            "Type" => "Page", "Parent" => pages_id, "Contents" => content, "Thumb" => thumb, "Annots" => vec![note.into(), field.into()],
            "Resources" => dictionary! { "XObject" => dictionary! { "Im1" => photo } },
            "PieceInfo" => dictionary! { "SampleApp" => dictionary! { "Private" => Object::string_literal("PRIVATE") } }, "LastModified" => Object::string_literal("D:20200101"),
        });
        doc.objects.insert(pages_id, Object::Dictionary(dictionary! { "Type" => "Pages", "Kids" => vec![page.into()], "Count" => 1 }));
        let xmp = doc
            .add_object(Stream::new(dictionary! { "Type" => "Metadata", "Subtype" => "XML" }, b"<x:xmpmeta>XMP-SAMPLE-AUTHOR</x:xmpmeta>".to_vec()));
        let catalog = doc.add_object(
            dictionary! { "Type" => "Catalog", "Pages" => pages_id, "Metadata" => xmp, "AcroForm" => dictionary! { "Fields" => vec![field.into()] } },
        );
        let leftover = doc.add_object(Stream::new(dictionary! {}, b"REMOVED-PAGE-LEFTOVER".to_vec()));
        let _ = leftover;
        let title = Object::String([&[0xfe, 0xff][..], &[0, b'S', 0, b'a', 0, b'm']].concat(), StringFormat::Hexadecimal);
        let info = doc.add_object(dictionary! {
            "Title" => title, "Author" => Object::string_literal("Jane Sample"), "Producer" => Object::string_literal("Sample Producer"),
            "GhostCalligrapherSigning" => Object::string_literal("SIGNING-RECORD"),
        });
        doc.trailer.set("Root", catalog);
        doc.trailer.set("Info", info);
        doc.trailer.set("ID", vec![Object::string_literal("SAMPLEID"), Object::string_literal("SAMPLEID")]);
        let mut out = Vec::new();
        doc.save_to(&mut out).unwrap_or_default();
        out
    }

    #[test]
    fn scan_finds_everything_and_changes_nothing() {
        let f = scan(&sample(), &[b"GhostCalligrapherSigning"]).unwrap_or_default();
        let keys: Vec<&str> = f.info.iter().map(|(k, _)| k.as_str()).collect();
        assert_eq!(keys, ["Title", "Author", "Producer"]);
        assert_eq!(f.info[0].1, "Sam");
        assert_eq!((f.xmp, f.private, f.dates, f.thumbs, f.authors, f.photos, f.unused, f.file_id), (1, 1, 3, 1, 1, 1, 1, true));
    }

    #[test]
    fn clean_keeps_pages_fields_and_signing_record() {
        let src = sample();
        let (pdf, f) = clean(&src, &[b"GhostCalligrapherSigning"], true).unwrap_or_default();
        assert_eq!(f.info.len(), 3);
        let doc = Document::load_mem(&pdf).unwrap_or_default();
        assert_eq!(doc.get_pages().len(), 1);
        assert!(!doc.trailer.has(b"ID"));
        let after = scan(&pdf, &[b"GhostCalligrapherSigning"]).unwrap_or_default();
        assert_eq!(after, Found::default(), "a second pass finds nothing");
        let text = doc.objects.values().map(|o| format!("{o:?}")).collect::<String>();
        assert!(text.contains("SIGNING-RECORD") && text.contains("sample_field"));
        for gone in ["COMMENT-AUTHOR-SAMPLE", "XMP-SAMPLE-AUTHOR", "PRIVATE", "THUMB", "REMOVED-PAGE-LEFTOVER", "Jane Sample", "Exif"] {
            assert!(!text.contains(gone), "{gone} should be gone");
        }
        let page = doc.get_pages().values().next().copied().unwrap_or((0, 0));
        assert_eq!(doc.get_page_content(page).unwrap_or_default().trim_ascii_end(), b"BT /F1 24 Tf 72 700 Td (SAMPLE PAGE 1) Tj ET");
    }

    #[test]
    fn keeps_typed_details_and_writes_plain_structure() {
        let (pdf, f) = clean(&sample(), &[b"GhostCalligrapherSigning", b"Author"], false).unwrap_or_default();
        assert_eq!(f.info.iter().map(|(k, _)| k.as_str()).collect::<Vec<_>>(), ["Title", "Producer"]);
        assert!(String::from_utf8_lossy(&pdf).contains("Jane Sample"));
    }

    #[test]
    fn refuses_what_it_cannot_read() {
        assert!(clean(b"not a pdf", &[], true).is_err());
    }
}
