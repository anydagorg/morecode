//! The images a pack's Markdown shows: files inside the problem's own directory, or inside `wiki/`
//! for a page.

use std::collections::BTreeSet;
use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};

use pulldown_cmark::{Event, Options, Parser, Tag};

/// The largest image a pack may ship.
pub const MAX_IMAGE_BYTES: u64 = 1 << 20;

/// The extensions an image may have (in any case), with their media types.
const TYPES: [(&str, &str); 6] = [
    ("png", "image/png"),
    ("jpg", "image/jpeg"),
    ("jpeg", "image/jpeg"),
    ("gif", "image/gif"),
    ("webp", "image/webp"),
    ("svg", "image/svg+xml"),
];

/// An image read from a problem's directory or from `wiki/`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Image {
    /// From the file's extension: `image/png`, …
    pub media_type: &'static str,
    /// The file as it is.
    pub bytes: Vec<u8>,
}

/// The images in `markdown` that name files of the pack, as written, each once: every image whose
/// destination is not a `data:`, `http:` or `https:` URL. Code is not looked into, and nor is raw
/// HTML, which the app does not render.
pub fn image_references(markdown: &str) -> BTreeSet<String> {
    let options = Options::ENABLE_TABLES
        | Options::ENABLE_STRIKETHROUGH
        | Options::ENABLE_TASKLISTS
        | Options::ENABLE_FOOTNOTES;
    Parser::new_ext(markdown, options)
        .filter_map(|event| match event {
            Event::Start(Tag::Image { dest_url, .. }) => Some(dest_url.into_string()),
            _ => None,
        })
        .filter(|url| {
            let scheme = url.split_once(':').map(|(scheme, _)| scheme);
            !scheme.is_some_and(|scheme| {
                ["data", "http", "https"]
                    .iter()
                    .any(|known| scheme.eq_ignore_ascii_case(known))
            })
        })
        .collect()
}

/// Reads the image `reference` of the Markdown in `dir`, a problem's directory or `wiki/`, or says
/// why it cannot be shown.
pub fn read_image(dir: &Path, reference: &str) -> Result<Image, String> {
    let (path, media_type) = locate_image(dir, reference)?;
    let bytes = read_bounded(&path, MAX_IMAGE_BYTES)?;
    Ok(Image { media_type, bytes })
}

/// The file `reference` names and its media type, without reading it.
pub(super) fn locate_image(dir: &Path, reference: &str) -> Result<(PathBuf, &'static str), String> {
    let relative = plain_path(reference)?;
    let extension = Path::new(relative)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or_default();
    let media_type = TYPES
        .iter()
        .find(|(known, _)| extension.eq_ignore_ascii_case(known))
        .map(|&(_, media_type)| media_type)
        .ok_or_else(|| "is not a png, jpg, jpeg, gif, webp or svg file".to_owned())?;
    Ok((regular_file(dir, relative, MAX_IMAGE_BYTES)?, media_type))
}

/// The path of a pack's file as Markdown writes it, without a leading `./`.
pub(super) fn plain_path(reference: &str) -> Result<&str, String> {
    let relative = reference.strip_prefix("./").unwrap_or(reference);
    if relative.starts_with('/') || relative.split('/').any(|part| part == "..") {
        return Err("leaves its directory".to_owned());
    }
    // A narrow alphabet, so the path in the Markdown is the same string wherever it is read: no
    // percent-encoding, no backslashes. No part starts with a dot: hidden files are not in a pack.
    let plain = relative.split('/').all(|part| {
        !part.is_empty()
            && !part.starts_with('.')
            && part
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
    });
    if plain {
        Ok(relative)
    } else {
        Err(
            "is not a relative path of letters, digits, `-`, `_` and `.` (no part starting with \
             a dot)"
                .to_owned(),
        )
    }
}

/// The file at `relative` in `dir`, when it is a regular file inside `dir` of at most `most` bytes.
pub(super) fn regular_file(dir: &Path, relative: &str, most: u64) -> Result<PathBuf, String> {
    let resolve = |path: &Path| {
        path.canonicalize().map_err(|e| match e.kind() {
            io::ErrorKind::NotFound => "missing".to_owned(),
            _ => format!("cannot read: {e}"),
        })
    };
    let path = resolve(&dir.join(relative))?;
    // A symbolic link may point anywhere.
    if !path.starts_with(resolve(dir)?) {
        return Err("leaves its directory".to_owned());
    }
    let meta = fs::metadata(&path).map_err(|e| format!("cannot read: {e}"))?;
    // Only a regular file is read: reading a pipe would block.
    if !meta.is_file() {
        return Err("is not a file".to_owned());
    }
    if meta.len() > most {
        return Err(too_big(most));
    }
    Ok(path)
}

/// The bytes of a file [`regular_file`] found, bounded again here: it may have grown since.
pub(super) fn read_bounded(path: &Path, most: u64) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    fs::File::open(path)
        .and_then(|file| file.take(most + 1).read_to_end(&mut bytes))
        .map_err(|e| format!("cannot read: {e}"))?;
    if bytes.len() as u64 > most {
        return Err(too_big(most));
    }
    Ok(bytes)
}

/// Whether `name` ends as an image's does.
pub(super) fn is_image_name(name: &str) -> bool {
    let extension = Path::new(name).extension().and_then(|e| e.to_str());
    extension.is_some_and(|extension| {
        TYPES
            .iter()
            .any(|(known, _)| extension.eq_ignore_ascii_case(known))
    })
}

fn too_big(most: u64) -> String {
    format!("is over the {most} byte ({} KiB) limit", most >> 10)
}
