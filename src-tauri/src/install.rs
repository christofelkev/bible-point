use std::collections::HashMap;
use std::io::{Cursor, Read};
use std::sync::atomic::{AtomicU64, Ordering};

use futures_util::StreamExt;
use rusqlite::{params, types::ValueRef, Connection, OpenFlags};
use serde_json::Value;
use tauri::{AppHandle, Emitter};

use crate::catalog;
use crate::model::{InstallProgress, Translation};

pub const PROGRESS_EVENT: &str = "bible-point://install-progress";

fn report(app: &AppHandle, translation_id: &str, phase: &str, percent: u8, message: Option<&str>) {
    let _ = app.emit(
        PROGRESS_EVENT,
        InstallProgress {
            translation_id: translation_id.to_string(),
            phase: phase.to_string(),
            percent,
            message: message.map(str::to_string),
        },
    );
}

/// Builds a progress callback that emits to the frontend.
pub fn emitter<'a>(app: &'a AppHandle, translation_id: &'a str) -> impl Fn(&str, u8) + 'a {
    move |phase, percent| report(app, translation_id, phase, percent, None)
}

/// Downloads a translation's verse-per-line archive, reporting real byte progress.
pub async fn download(app: &AppHandle, translation_id: &str) -> Result<Vec<u8>, String> {
    let response = catalog::http_client()?
        .get(catalog::pack_url(translation_id))
        .send()
        .await
        .map_err(|e| format!("gagal mengunduh: {e}"))?
        .error_for_status()
        .map_err(|e| format!("berkas tidak tersedia di server: {e}"))?;

    let total = response.content_length();
    let mut bytes = Vec::with_capacity(total.unwrap_or(4 << 20) as usize);
    let mut stream = response.bytes_stream();
    let mut last_reported = 0u8;

    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| format!("unduhan terputus: {e}"))?;
        bytes.extend_from_slice(&chunk);

        // Without a Content-Length the percentage would be a guess, so hold at
        // zero and let the phase label carry the "still working" signal.
        if let Some(total) = total.filter(|t| *t > 0) {
            let percent = ((bytes.len() as u64 * 100) / total).min(100) as u8;
            // One event per whole percent; per-chunk emits would flood the UI.
            if percent > last_reported {
                last_reported = percent;
                report(app, translation_id, "downloading", percent, None);
            }
        }
    }

    Ok(bytes)
}

/// Reads verse-per-line text from a file the operator supplied directly.
///
/// Sideloading is the legitimate route for translations the catalog does not
/// carry — a church's own licensed copy, or a text with no online distribution
/// at all. Accepts plain VPL `.txt`, `.zip` archives, OSIS/Zefania XML, JSON,
/// and SQLite Bible databases (MySword / MyBible / OpenLP / BibleTime),
/// normalising everything into VPL (`USFM CH:VS text\n`) so `parse_vpl` and
/// `canonical_book_id` handle the rest uniformly.
pub fn read_local_pack(bytes: &[u8], file_name: &str) -> Result<String, String> {
    if bytes.is_empty() {
        return Err("berkas kosong".into());
    }

    // Zip archives begin with the local file header signature "PK\x03\x04";
    // sniffing the contents is more reliable than trusting the file extension.
    if bytes.starts_with(b"PK\x03\x04") {
        let (entry_name, entry_bytes) = extract_local_zip_entry(bytes, file_name)?;
        return read_unarchived_pack(&entry_bytes, &entry_name);
    }

    read_unarchived_pack(bytes, file_name)
}

fn read_unarchived_pack(bytes: &[u8], file_name: &str) -> Result<String, String> {
    if bytes.starts_with(b"SQLite format 3\0") {
        return sqlite_to_vpl(bytes);
    }

    let raw_text = String::from_utf8_lossy(bytes);
    let text = raw_text.strip_prefix('\u{FEFF}').unwrap_or(&raw_text);
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err("berkas kosong".into());
    }

    let lower_name = file_name.to_ascii_lowercase();

    if trimmed.starts_with('<')
        && (trimmed.starts_with("<?xml")
            || trimmed.contains("<XMLBIBLE")
            || trimmed.contains("<xmlbible")
            || trimmed.contains("<osis")
            || trimmed.contains("<OSIS")
            || trimmed.contains("<verse")
            || trimmed.contains("<VERS")
            || trimmed.contains("<BIBLEBOOK")
            || lower_name.ends_with(".xml")
            || lower_name.ends_with(".osis"))
    {
        return xml_to_vpl(trimmed);
    }

    if (trimmed.starts_with('{') || trimmed.starts_with('['))
        && (lower_name.ends_with(".json") || serde_json::from_str::<Value>(trimmed).is_ok())
    {
        return json_to_vpl(trimmed);
    }

    Ok(text.to_string())
}

/// Extracts the primary Bible payload from a sideloaded zip archive.
fn extract_local_zip_entry(archive: &[u8], file_name: &str) -> Result<(String, Vec<u8>), String> {
    let mut zip = zip::ZipArchive::new(Cursor::new(archive))
        .map_err(|e| format!("arsip rusak: {e}"))?;

    let names: Vec<String> = (0..zip.len())
        .filter_map(|i| {
            zip.by_index(i)
                .ok()
                .filter(|f| !f.is_dir())
                .map(|f| f.name().to_string())
        })
        .collect();

    let stem = file_name
        .rsplit_once('.')
        .map(|(s, _)| s)
        .unwrap_or(file_name);

    let chosen = names
        .iter()
        .find(|n| n.ends_with("_vpl.txt") || *n == &format!("{stem}.txt"))
        .or_else(|| {
            names.iter().find(|n| {
                let l = n.to_ascii_lowercase();
                l.ends_with(".xml") || l.ends_with(".osis")
            })
        })
        .or_else(|| {
            names
                .iter()
                .find(|n| n.to_ascii_lowercase().ends_with(".json"))
        })
        .or_else(|| {
            names.iter().find(|n| {
                let l = n.to_ascii_lowercase();
                l.ends_with(".sqlite")
                    || l.ends_with(".sqlite3")
                    || l.ends_with(".mybible")
                    || l.ends_with(".db")
            })
        })
        .or_else(|| {
            names
                .iter()
                .find(|n| n.to_ascii_lowercase().ends_with(".txt"))
        })
        .cloned()
        .ok_or_else(|| {
            "arsip tidak memuat berkas Alkitab (.txt, .xml, .json, atau .sqlite)".to_string()
        })?;

    let mut file = zip
        .by_name(&chosen)
        .map_err(|e| format!("gagal membuka {chosen}: {e}"))?;
    let mut raw = Vec::new();
    file.read_to_end(&mut raw)
        .map_err(|e| format!("gagal membaca {chosen}: {e}"))?;

    Ok((chosen, raw))
}

/// Pulls the verse-per-line text out of the downloaded archive.
///
/// eBible packs the same text in several formats; the `.txt` member is the
/// verse-per-line one, and it is the only member this app reads.
pub fn extract_vpl(archive: &[u8], translation_id: &str) -> Result<String, String> {
    let mut zip = zip::ZipArchive::new(Cursor::new(archive))
        .map_err(|e| format!("arsip rusak: {e}"))?;

    let names: Vec<String> = (0..zip.len())
        .filter_map(|i| zip.by_index(i).ok().map(|f| f.name().to_string()))
        .collect();

    // Prefer eBible's own naming; fall back to any .txt so a zip assembled by
    // hand still works when someone sideloads one.
    let name = names
        .iter()
        .find(|n| n.ends_with("_vpl.txt") || *n == &format!("{translation_id}.txt"))
        .or_else(|| names.iter().find(|n| n.to_ascii_lowercase().ends_with(".txt")))
        .cloned()
        .ok_or_else(|| "arsip tidak memuat berkas teks verse-per-line".to_string())?;

    let mut file = zip.by_name(&name).map_err(|e| format!("gagal membuka {name}: {e}"))?;
    let mut raw = Vec::new();
    file.read_to_end(&mut raw).map_err(|e| format!("gagal membaca {name}: {e}"))?;

    Ok(String::from_utf8_lossy(&raw).into_owned())
}

/// One parsed line of verse-per-line text.
pub struct ParsedVerse<'a> {
    pub book_id: &'a str,
    pub chapter: i64,
    pub verse: i64,
    pub text: &'a str,
}

/// Translates eBible's book codes into the USFM codes the rest of the app uses.
///
/// eBible diverges from USFM for eleven books. Storing its codes unchanged
/// would make John, Philippians, Mark and James unreachable — the frontend
/// looks them up as JHN, PHP, MRK, JAS — so normalisation happens here, at the
/// only point where foreign codes enter the system. Everything downstream of
/// the database speaks USFM and nothing else.
fn canonical_book_id(code: &str) -> &str {
    match code {
        "SOL" => "SNG",
        "EZE" => "EZK",
        "JOE" => "JOL",
        "NAH" => "NAM",
        "MAR" => "MRK",
        "JOH" => "JHN",
        "PHI" => "PHP",
        "JAM" => "JAS",
        "1JO" => "1JN",
        "2JO" => "2JN",
        "3JO" => "3JN",
        other => other,
    }
}

/// Parses `BOOK C:V text` lines, skipping anything that does not match.
///
/// Real files carry blank lines and the occasional verse with empty text (a
/// verse number present in the versification but absent from this translation);
/// both are dropped rather than stored as empty rows the operator could project.
pub fn parse_vpl(body: &str) -> Vec<ParsedVerse<'_>> {
    let mut out = Vec::with_capacity(32_000);
    let body = body.strip_prefix('\u{FEFF}').unwrap_or(body);

    for line in body.lines() {
        let line = line.trim_end_matches('\r');

        // "GEN 1:1 In the beginning..." — book, then chapter:verse, then the
        // rest of the line, which may itself contain spaces and colons.
        let Some((book_id, rest)) = line.split_once(' ') else { continue };
        if book_id.len() != 3 || !book_id.bytes().all(|b| b.is_ascii_alphanumeric()) {
            continue;
        }

        let Some((chapter_verse, text)) = rest.split_once(' ') else { continue };
        let Some((c, v)) = chapter_verse.split_once(':') else { continue };
        let (Ok(chapter), Ok(verse)) = (c.parse::<i64>(), v.parse::<i64>()) else { continue };

        let text = text.trim();
        if text.is_empty() {
            continue;
        }

        out.push(ParsedVerse { book_id: canonical_book_id(book_id), chapter, verse, text });
    }

    out
}

const USFM_BOOKS_66: [&str; 66] = [
    "GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA",
    "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB", "PSA", "PRO",
    "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO",
    "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL",
    "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH",
    "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS",
    "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV",
];

fn book_number_to_usfm(num: i64) -> Option<&'static str> {
    if (1..=66).contains(&num) {
        Some(USFM_BOOKS_66[(num - 1) as usize])
    } else {
        None
    }
}

/// Maps MyBible `book_number` (10..=730, with deuterocanonical gaps) to USFM.
fn mybible_number_to_usfm(num: i64) -> Option<&'static str> {
    match num {
        10 => Some("GEN"), 20 => Some("EXO"), 30 => Some("LEV"), 40 => Some("NUM"),
        50 => Some("DEU"), 60 => Some("JOS"), 70 => Some("JDG"), 80 => Some("RUT"),
        90 => Some("1SA"), 100 => Some("2SA"), 110 => Some("1KI"), 120 => Some("2KI"),
        130 => Some("1CH"), 140 => Some("2CH"), 150 => Some("EZR"), 160 => Some("NEH"),
        190 => Some("EST"), 220 => Some("JOB"), 230 => Some("PSA"), 240 => Some("PRO"),
        250 => Some("ECC"), 260 => Some("SNG"), 290 => Some("ISA"), 300 => Some("JER"),
        310 => Some("LAM"), 330 => Some("EZK"), 340 => Some("DAN"), 350 => Some("HOS"),
        360 => Some("JOL"), 370 => Some("AMO"), 380 => Some("OBA"), 390 => Some("JON"),
        400 => Some("MIC"), 410 => Some("NAM"), 420 => Some("HAB"), 430 => Some("ZEP"),
        440 => Some("HAG"), 450 => Some("ZEC"), 460 => Some("MAL"),
        470 => Some("MAT"), 480 => Some("MRK"), 490 => Some("LUK"), 500 => Some("JHN"),
        510 => Some("ACT"), 520 => Some("ROM"), 530 => Some("1CO"), 540 => Some("2CO"),
        550 => Some("GAL"), 560 => Some("EPH"), 570 => Some("PHP"), 580 => Some("COL"),
        590 => Some("1TH"), 600 => Some("2TH"), 610 => Some("1TI"), 620 => Some("2TI"),
        630 => Some("TIT"), 640 => Some("PHM"), 650 => Some("HEB"), 660 => Some("JAS"),
        670 => Some("1PE"), 680 => Some("2PE"), 690 => Some("1JN"), 700 => Some("2JN"),
        710 => Some("3JN"), 720 => Some("JUD"), 730 => Some("REV"),
        _ => None,
    }
}

/// Normalises USFM, OSIS, eBible, English, or Indonesian book names/codes to USFM.
fn book_to_usfm(raw: &str) -> Option<&'static str> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }

    if let Ok(n) = trimmed.parse::<i64>() {
        return book_number_to_usfm(n);
    }

    let key: String = trimmed
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_lowercase())
        .collect();

    match key.as_str() {
        "gen" | "genesis" | "kejadian" | "kej" | "gn" => Some("GEN"),
        "exo" | "exod" | "exodus" | "keluaran" | "kel" | "ex" => Some("EXO"),
        "lev" | "leviticus" | "imamat" | "ima" | "lv" => Some("LEV"),
        "num" | "numbers" | "bilangan" | "bil" | "nm" => Some("NUM"),
        "deu" | "deut" | "deuteronomy" | "ulangan" | "ul" | "dt" => Some("DEU"),
        "jos" | "josh" | "joshua" | "yosua" | "yos" => Some("JOS"),
        "jdg" | "judg" | "judges" | "hakimhakim" | "hak" => Some("JDG"),
        "rut" | "ruth" => Some("RUT"),
        "1sa" | "1sam" | "1samuel" | "isamuel" | "isam" => Some("1SA"),
        "2sa" | "2sam" | "2samuel" | "iisamuel" | "iisam" => Some("2SA"),
        "1ki" | "1kgs" | "1kings" | "1rajaraja" | "1raj" | "ikings" => Some("1KI"),
        "2ki" | "2kgs" | "2kings" | "2rajaraja" | "2raj" | "iikings" => Some("2KI"),
        "1ch" | "1chr" | "1chronicles" | "1tawarikh" | "1taw" | "ichronicles" => Some("1CH"),
        "2ch" | "2chr" | "2chronicles" | "2tawarikh" | "2taw" | "iichronicles" => Some("2CH"),
        "ezr" | "ezra" => Some("EZR"),
        "neh" | "nehemiah" | "nehemia" => Some("NEH"),
        "est" | "esth" | "esther" | "ester" => Some("EST"),
        "job" | "ayub" | "ayb" => Some("JOB"),
        "psa" | "ps" | "psalm" | "psalms" | "mazmur" | "mzm" => Some("PSA"),
        "pro" | "prov" | "proverbs" | "amsal" | "ams" => Some("PRO"),
        "ecc" | "eccl" | "eccles" | "ecclesiastes" | "pengkhotbah" | "pkh" => Some("ECC"),
        "sng" | "sol" | "song" | "songofsongs" | "songofsolomon" | "cant" | "kidungagung" | "kid" => Some("SNG"),
        "isa" | "isaiah" | "yesaya" | "yes" => Some("ISA"),
        "jer" | "jeremiah" | "yeremia" | "yer" => Some("JER"),
        "lam" | "lamentations" | "ratapan" | "rat" => Some("LAM"),
        "ezk" | "eze" | "ezek" | "ezekiel" | "yehezkiel" | "yeh" => Some("EZK"),
        "dan" | "daniel" => Some("DAN"),
        "hos" | "hosea" => Some("HOS"),
        "jol" | "joe" | "joel" | "yoel" | "yl" => Some("JOL"),
        "amo" | "amos" => Some("AMO"),
        "oba" | "obad" | "obadiah" | "obaja" | "ob" => Some("OBA"),
        "jon" | "jonah" | "yunus" | "yun" => Some("JON"),
        "mic" | "micah" | "mikha" | "mi" => Some("MIC"),
        "nam" | "nah" | "nahum" => Some("NAM"),
        "hab" | "habakkuk" | "habakuk" => Some("HAB"),
        "zep" | "zeph" | "zephaniah" | "zefanya" | "zef" => Some("ZEP"),
        "hag" | "haggai" | "hagai" => Some("HAG"),
        "zec" | "zech" | "zechariah" | "zakharia" | "za" => Some("ZEC"),
        "mal" | "malachi" | "maleakhi" => Some("MAL"),
        "mat" | "matt" | "matthew" | "matius" | "mt" => Some("MAT"),
        "mrk" | "mar" | "mark" | "markus" | "mk" => Some("MRK"),
        "luk" | "luke" | "lukas" | "lk" => Some("LUK"),
        "jhn" | "joh" | "john" | "yohanes" | "yoh" | "jn" => Some("JHN"),
        "act" | "acts" | "kisahpararasul" | "kis" => Some("ACT"),
        "rom" | "romans" | "roma" => Some("ROM"),
        "1co" | "1cor" | "1corinthians" | "1korintus" | "1kor" => Some("1CO"),
        "2co" | "2cor" | "2corinthians" | "2korintus" | "2kor" => Some("2CO"),
        "gal" | "galatians" | "galatia" => Some("GAL"),
        "eph" | "ephesians" | "efesus" | "ef" => Some("EPH"),
        "php" | "phi" | "phil" | "philippians" | "filipi" | "flp" => Some("PHP"),
        "col" | "colossians" | "kolose" | "kol" => Some("COL"),
        "1th" | "1thes" | "1thess" | "1thessalonians" | "1tesalonika" | "1tes" => Some("1TH"),
        "2th" | "2thes" | "2thess" | "2thessalonians" | "2tesalonika" | "2tes" => Some("2TH"),
        "1ti" | "1tim" | "1timothy" | "1timotius" => Some("1TI"),
        "2ti" | "2tim" | "2timothy" | "2timotius" => Some("2TI"),
        "tit" | "titus" => Some("TIT"),
        "phm" | "phlm" | "philemon" | "filemon" | "flm" => Some("PHM"),
        "heb" | "hebrews" | "ibrani" | "ibr" => Some("HEB"),
        "jas" | "jam" | "james" | "yakobus" | "yak" => Some("JAS"),
        "1pe" | "1pet" | "1peter" | "1petrus" | "1ptr" => Some("1PE"),
        "2pe" | "2pet" | "2peter" | "2petrus" | "2ptr" => Some("2PE"),
        "1jn" | "1jo" | "1john" | "1yohanes" | "1yoh" => Some("1JN"),
        "2jn" | "2jo" | "2john" | "2yohanes" | "2yoh" => Some("2JN"),
        "3jn" | "3jo" | "3john" | "3yohanes" | "3yoh" => Some("3JN"),
        "jud" | "jude" | "yudas" | "yud" => Some("JUD"),
        "rev" | "revelation" | "wahyu" | "why" | "apocalypse" => Some("REV"),
        _ => None,
    }
}

fn push_vpl_line(out: &mut String, book: &str, chapter: i64, verse: i64, raw_text: &str) {
    if chapter <= 0 || verse <= 0 {
        return;
    }
    let clean: String = raw_text.split_whitespace().collect::<Vec<_>>().join(" ");
    if clean.is_empty() {
        return;
    }
    out.push_str(book);
    out.push(' ');
    out.push_str(&chapter.to_string());
    out.push(':');
    out.push_str(&verse.to_string());
    out.push(' ');
    out.push_str(&clean);
    out.push('\n');
}

// ---------------------------------------------------------------------------
// OSIS XML & Zefania XML parser
// ---------------------------------------------------------------------------

fn decode_xml_entities(input: &str) -> String {
    if !input.contains('&') {
        return input.to_string();
    }
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(amp) = rest.find('&') {
        out.push_str(&rest[..amp]);
        let after_amp = &rest[amp + 1..];
        if let Some(semi) = after_amp.find(';') {
            if semi <= 12 {
                let entity = &after_amp[..semi];
                let decoded = match entity {
                    "amp" => Some('&'),
                    "lt" => Some('<'),
                    "gt" => Some('>'),
                    "quot" => Some('"'),
                    "apos" => Some('\''),
                    "nbsp" => Some(' '),
                    _ if entity.starts_with("#x") || entity.starts_with("#X") => {
                        u32::from_str_radix(&entity[2..], 16).ok().and_then(char::from_u32)
                    }
                    _ if entity.starts_with('#') => {
                        entity[1..].parse::<u32>().ok().and_then(char::from_u32)
                    }
                    _ => None,
                };
                if let Some(ch) = decoded {
                    out.push(ch);
                    rest = &after_amp[semi + 1..];
                    continue;
                }
            }
        }
        out.push('&');
        rest = after_amp;
    }
    out.push_str(rest);
    out
}

fn find_tag_end(xml: &str, start: usize) -> Option<usize> {
    let bytes = xml.as_bytes();
    let mut quote: Option<u8> = None;
    let mut i = start;
    while i < bytes.len() {
        let b = bytes[i];
        match quote {
            Some(q) if b == q => quote = None,
            Some(_) => {}
            None if b == b'"' || b == b'\'' => quote = Some(b),
            None if b == b'>' => return Some(i),
            _ => {}
        }
        i += 1;
    }
    None
}

fn parse_xml_attrs(raw_attrs: &str) -> Vec<(String, String)> {
    let mut attrs = Vec::new();
    let mut s = raw_attrs.trim();
    while !s.is_empty() {
        let Some(eq_idx) = s.find('=') else { break };
        let name = s[..eq_idx].trim();
        let after_eq = s[eq_idx + 1..].trim_start();
        let Some(quote_char) = after_eq.chars().next().filter(|&c| c == '"' || c == '\'') else {
            break;
        };
        let after_quote = &after_eq[1..];
        let Some(end_q) = after_quote.find(quote_char) else {
            break;
        };
        let val = decode_xml_entities(&after_quote[..end_q]);
        if !name.is_empty() {
            attrs.push((name.to_ascii_lowercase(), val));
        }
        s = after_quote[end_q + 1..].trim_start();
    }
    attrs
}

fn attr_val<'a>(attrs: &'a [(String, String)], key: &str) -> Option<&'a str> {
    attrs.iter().find(|(k, _)| k == key).map(|(_, v)| v.as_str())
}

fn parse_osis_ref(osis_ref: &str) -> Option<(&'static str, i64, i64)> {
    let first = osis_ref.split_whitespace().next()?;
    let base = first.split('!').next().unwrap_or(first);
    let mut parts = base.split('.');
    let book_raw = parts.next()?;
    let chap: i64 = parts.next()?.parse().ok()?;
    let verse: i64 = parts.next()?.parse().ok()?;
    let book = book_to_usfm(book_raw)?;
    Some((book, chap, verse))
}

/// Converts OSIS XML (`<verse osisID=...>` / `<verse sID=.../>`) and Zefania XML
/// (`<BIBLEBOOK><CHAPTER><VERS>`) into VPL lines.
fn xml_to_vpl(xml: &str) -> Result<String, String> {
    let mut out = String::with_capacity(xml.len() / 2);
    let mut pos = 0usize;

    let mut active_verse: Option<(&'static str, i64, i64)> = None;
    let mut active_is_milestone = false;
    let mut verse_buf = String::new();
    let mut skip_depth = 0usize;

    // Zefania context
    let mut zef_book: Option<&'static str> = None;
    let mut zef_chap: Option<i64> = None;

    let flush_verse = |out: &mut String,
                       active: &mut Option<(&'static str, i64, i64)>,
                       buf: &mut String| {
        if let Some((b, c, v)) = active.take() {
            push_vpl_line(out, b, c, v, buf);
        }
        buf.clear();
    };

    while pos < xml.len() {
        let Some(rel_lt) = xml[pos..].find('<') else {
            if active_verse.is_some() && skip_depth == 0 {
                verse_buf.push_str(&decode_xml_entities(&xml[pos..]));
            }
            break;
        };

        if rel_lt > 0 && active_verse.is_some() && skip_depth == 0 {
            verse_buf.push_str(&decode_xml_entities(&xml[pos..pos + rel_lt]));
        }

        let lt = pos + rel_lt;
        let after_lt = &xml[lt..];

        if after_lt.starts_with("<!--") {
            if let Some(end) = after_lt.find("-->") {
                pos = lt + end + 3;
                continue;
            }
            break;
        }
        if after_lt.starts_with("<![CDATA[") {
            if let Some(end) = after_lt.find("]]>") {
                if active_verse.is_some() && skip_depth == 0 {
                    verse_buf.push_str(&after_lt[9..end]);
                }
                pos = lt + end + 3;
                continue;
            }
            break;
        }
        if after_lt.starts_with("<?") || after_lt.starts_with("<!") {
            if let Some(end) = after_lt.find('>') {
                pos = lt + end + 1;
                continue;
            }
            break;
        }

        let Some(tag_end) = find_tag_end(xml, lt + 1) else {
            break;
        };
        let raw_tag = xml[lt + 1..tag_end].trim();
        pos = tag_end + 1;

        if raw_tag.is_empty() {
            continue;
        }

        let is_closing = raw_tag.starts_with('/');
        let is_self_closing = !is_closing && raw_tag.ends_with('/');
        let body = raw_tag
            .trim_start_matches('/')
            .trim_end_matches('/')
            .trim();

        let (raw_name, raw_attrs) = match body.find(char::is_whitespace) {
            Some(idx) => (&body[..idx], &body[idx..]),
            None => (body, ""),
        };
        let local_name = raw_name
            .rsplit_once(':')
            .map(|(_, local)| local)
            .unwrap_or(raw_name)
            .to_ascii_lowercase();

        if is_closing {
            match local_name.as_str() {
                "note" | "figure" | "header" | "osisheader" | "teiheader" => {
                    skip_depth = skip_depth.saturating_sub(1);
                }
                "verse" | "vers" => {
                    if !active_is_milestone {
                        flush_verse(&mut out, &mut active_verse, &mut verse_buf);
                    }
                }
                "chapter" => {
                    if active_is_milestone {
                        flush_verse(&mut out, &mut active_verse, &mut verse_buf);
                        active_is_milestone = false;
                    }
                    zef_chap = None;
                }
                "biblebook" => {
                    zef_book = None;
                    zef_chap = None;
                }
                _ => {}
            }
            continue;
        }

        match local_name.as_str() {
            "note" | "figure" | "header" | "osisheader" | "teiheader" => {
                if !is_self_closing {
                    skip_depth += 1;
                }
            }
            "lb" | "br" => {
                if active_verse.is_some() && skip_depth == 0 && !verse_buf.ends_with(char::is_whitespace) {
                    verse_buf.push(' ');
                }
            }
            "biblebook" => {
                let attrs = parse_xml_attrs(raw_attrs);
                zef_book = attr_val(&attrs, "bnumber")
                    .and_then(|n| n.trim().parse::<i64>().ok())
                    .and_then(book_number_to_usfm)
                    .or_else(|| attr_val(&attrs, "bsname").and_then(book_to_usfm))
                    .or_else(|| attr_val(&attrs, "bname").and_then(book_to_usfm));
                zef_chap = None;
            }
            "chapter" => {
                let attrs = parse_xml_attrs(raw_attrs);
                if let Some(cn) = attr_val(&attrs, "cnumber").and_then(|c| c.trim().parse::<i64>().ok()) {
                    zef_chap = Some(cn);
                }
            }
            "vers" => {
                let attrs = parse_xml_attrs(raw_attrs);
                if let (Some(b), Some(c), Some(v)) = (
                    zef_book,
                    zef_chap,
                    attr_val(&attrs, "vnumber").and_then(|v| v.trim().parse::<i64>().ok()),
                ) {
                    flush_verse(&mut out, &mut active_verse, &mut verse_buf);
                    if !is_self_closing {
                        active_verse = Some((b, c, v));
                        active_is_milestone = false;
                    }
                }
            }
            "verse" => {
                let attrs = parse_xml_attrs(raw_attrs);
                let has_eid = attr_val(&attrs, "eid").is_some();
                let osis_ref = attr_val(&attrs, "osisid").or_else(|| attr_val(&attrs, "sid"));

                if has_eid && osis_ref.is_none() {
                    flush_verse(&mut out, &mut active_verse, &mut verse_buf);
                    active_is_milestone = false;
                } else if let Some(parsed) = osis_ref.and_then(parse_osis_ref) {
                    flush_verse(&mut out, &mut active_verse, &mut verse_buf);
                    active_verse = Some(parsed);
                    active_is_milestone = is_self_closing;
                }
            }
            _ => {}
        }
    }

    flush_verse(&mut out, &mut active_verse, &mut verse_buf);

    if out.is_empty() {
        return Err("berkas XML tidak memuat ayat OSIS atau Zefania yang dikenali".into());
    }
    Ok(out)
}

// ---------------------------------------------------------------------------
// JSON Bible parser
// ---------------------------------------------------------------------------

fn json_int(val: &Value) -> Option<i64> {
    val.as_i64()
        .or_else(|| val.as_u64().and_then(|u| i64::try_from(u).ok()))
        .or_else(|| val.as_str().and_then(|s| s.trim().parse::<i64>().ok()))
}

fn json_str<'a>(obj: &'a serde_json::Map<String, Value>, keys: &[&str]) -> Option<&'a str> {
    keys.iter().find_map(|k| obj.get(*k).and_then(|v| v.as_str()))
}

fn json_book_from_obj(obj: &serde_json::Map<String, Value>) -> Option<&'static str> {
    let keys = [
        "book_id", "bookId", "book", "osis", "usfm", "id", "code",
        "book_name", "bookName", "name", "abbrev", "book_number", "bookNumber", "bnumber", "b",
    ];
    for k in keys {
        if let Some(v) = obj.get(k) {
            if let Some(s) = v.as_str() {
                if let Some(b) = book_to_usfm(s) {
                    return Some(b);
                }
            } else if let Some(n) = json_int(v) {
                if let Some(b) = book_number_to_usfm(n) {
                    return Some(b);
                }
            }
        }
    }
    None
}

fn extract_json_verses_in_chapter(
    out: &mut String,
    book: &str,
    chapter: i64,
    val: &Value,
) {
    match val {
        Value::Array(arr) => {
            for (idx, item) in arr.iter().enumerate() {
                let fallback_v = (idx + 1) as i64;
                match item {
                    Value::String(text) => push_vpl_line(out, book, chapter, fallback_v, text),
                    Value::Object(obj) => {
                        let v_num = ["verse", "verse_number", "verseNumber", "v", "ver"]
                            .iter()
                            .find_map(|k| obj.get(*k).and_then(json_int))
                            .unwrap_or(fallback_v);
                        if let Some(text) = json_str(obj, &["text", "verse_text", "verseText", "t", "content", "scripture"]) {
                            push_vpl_line(out, book, chapter, v_num, text);
                        }
                    }
                    _ => {}
                }
            }
        }
        Value::Object(map) => {
            if let Some(verses_val) = map.get("verses") {
                let c_num = ["chapter", "chapter_number", "chapterNumber", "c", "chap"]
                    .iter()
                    .find_map(|k| map.get(*k).and_then(json_int))
                    .unwrap_or(chapter);
                extract_json_verses_in_chapter(out, book, c_num, verses_val);
                return;
            }
            for (k, v) in map {
                let Ok(v_num) = k.trim().parse::<i64>() else { continue };
                match v {
                    Value::String(text) => push_vpl_line(out, book, chapter, v_num, text),
                    Value::Object(obj) => {
                        if let Some(text) = json_str(obj, &["text", "verse_text", "verseText", "t", "content", "scripture"]) {
                            push_vpl_line(out, book, chapter, v_num, text);
                        }
                    }
                    _ => {}
                }
            }
        }
        _ => {}
    }
}

fn extract_json_chapters(out: &mut String, book: &str, val: &Value) {
    match val {
        Value::Array(chaps) => {
            for (idx, chap_val) in chaps.iter().enumerate() {
                let fallback_c = (idx + 1) as i64;
                let c_num = chap_val
                    .as_object()
                    .and_then(|o| {
                        ["chapter", "chapter_number", "chapterNumber", "c", "chap"]
                            .iter()
                            .find_map(|k| o.get(*k).and_then(json_int))
                    })
                    .unwrap_or(fallback_c);
                extract_json_verses_in_chapter(out, book, c_num, chap_val);
            }
        }
        Value::Object(chaps_map) => {
            for (k, chap_val) in chaps_map {
                if let Ok(c_num) = k.trim().parse::<i64>() {
                    extract_json_verses_in_chapter(out, book, c_num, chap_val);
                }
            }
        }
        _ => {}
    }
}

fn extract_json_array(out: &mut String, arr: &[Value]) {
    for item in arr {
        let Some(obj) = item.as_object() else { continue };

        if let Some(chapters) = obj.get("chapters") {
            if let Some(book) = json_book_from_obj(obj) {
                extract_json_chapters(out, book, chapters);
                continue;
            }
        }

        let Some(book) = json_book_from_obj(obj) else { continue };
        let Some(chap) = ["chapter", "chapter_number", "chapterNumber", "c", "chap"]
            .iter()
            .find_map(|k| obj.get(*k).and_then(json_int))
        else {
            continue;
        };
        let Some(verse) = ["verse", "verse_number", "verseNumber", "v", "ver"]
            .iter()
            .find_map(|k| obj.get(*k).and_then(json_int))
        else {
            continue;
        };
        let Some(text) = json_str(obj, &["text", "verse_text", "verseText", "t", "content", "scripture"]) else {
            continue;
        };
        push_vpl_line(out, book, chap, verse, text);
    }
}

/// Converts common Bible JSON formats into VPL lines.
fn json_to_vpl(text: &str) -> Result<String, String> {
    let val: Value =
        serde_json::from_str(text).map_err(|e| format!("format JSON tidak valid: {e}"))?;
    let mut out = String::new();

    match &val {
        Value::Array(arr) => extract_json_array(&mut out, arr),
        Value::Object(map) => {
            if let Some(Value::Array(verses)) = map.get("verses") {
                extract_json_array(&mut out, verses);
            } else if let Some(books_val) =
                map.get("books").or_else(|| map.get("Book")).or_else(|| map.get("data"))
            {
                match books_val {
                    Value::Array(arr) => extract_json_array(&mut out, arr),
                    Value::Object(book_map) => {
                        for (k, v) in book_map {
                            if let Some(book) = book_to_usfm(k) {
                                if let Some(chaps) = v.as_object().and_then(|o| o.get("chapters")) {
                                    extract_json_chapters(&mut out, book, chaps);
                                } else {
                                    extract_json_chapters(&mut out, book, v);
                                }
                            }
                        }
                    }
                    _ => {}
                }
            } else {
                for (k, v) in map {
                    if let Some(book) = book_to_usfm(k) {
                        if let Some(chaps) = v.as_object().and_then(|o| o.get("chapters")) {
                            extract_json_chapters(&mut out, book, chaps);
                        } else {
                            extract_json_chapters(&mut out, book, v);
                        }
                    }
                }
            }
        }
        _ => {}
    }

    if out.is_empty() {
        return Err("berkas JSON tidak memuat struktur ayat Alkitab yang dikenali".into());
    }
    Ok(out)
}

// ---------------------------------------------------------------------------
// Local SQLite Bible parser (MySword / MyBible / OpenLP / BibleTime)
// ---------------------------------------------------------------------------

struct TempSqliteFile(std::path::PathBuf);

impl Drop for TempSqliteFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

static SQLITE_TEMP_SEQ: AtomicU64 = AtomicU64::new(0);

fn quote_ident(ident: &str) -> String {
    format!("\"{}\"", ident.replace('"', "\"\""))
}

fn table_columns(conn: &Connection, table: &str) -> Result<Vec<String>, String> {
    let sql = format!("PRAGMA table_info({})", quote_ident(table));
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let cols = stmt
        .query_map([], |r| r.get::<_, String>(1))
        .map_err(|e| e.to_string())?
        .filter_map(Result::ok)
        .collect();
    Ok(cols)
}

fn find_col<'a>(cols: &'a [String], candidates: &[&str]) -> Option<&'a str> {
    candidates.iter().find_map(|cand| {
        cols.iter()
            .find(|c| c.eq_ignore_ascii_case(cand))
            .map(|c| c.as_str())
    })
}

fn clean_sqlite_verse_text(raw: &str) -> String {
    if !raw.contains('<') || !raw.contains('>') {
        return raw.to_string();
    }
    let mut out = String::with_capacity(raw.len());
    let mut rest = raw;
    while let Some(lt) = rest.find('<') {
        out.push_str(&rest[..lt]);
        let after_lt = &rest[lt + 1..];
        let starts_tag = after_lt
            .chars()
            .next()
            .is_some_and(|c| c.is_ascii_alphabetic() || c == '/');
        if starts_tag {
            if let Some(gt) = after_lt.find('>') {
                let tag = after_lt[..gt].trim();
                if tag.eq_ignore_ascii_case("br") || tag.eq_ignore_ascii_case("br/") {
                    out.push(' ');
                }
                rest = &after_lt[gt + 1..];
                continue;
            }
        }
        out.push('<');
        rest = after_lt;
    }
    out.push_str(rest);
    out
}

fn value_as_i64(val: ValueRef<'_>) -> Option<i64> {
    match val {
        ValueRef::Integer(n) => Some(n),
        ValueRef::Text(b) => std::str::from_utf8(b).ok()?.trim().parse::<i64>().ok(),
        _ => None,
    }
}

fn value_as_string(val: ValueRef<'_>) -> Option<String> {
    match val {
        ValueRef::Text(b) => Some(String::from_utf8_lossy(b).into_owned()),
        ValueRef::Integer(n) => Some(n.to_string()),
        _ => None,
    }
}

/// Extracts verses from an external SQLite Bible file (MySword / MyBible / OpenLP / BibleTime).
fn sqlite_to_vpl(bytes: &[u8]) -> Result<String, String> {
    let seq = SQLITE_TEMP_SEQ.fetch_add(1, Ordering::Relaxed);
    let temp_path = std::env::temp_dir().join(format!(
        "bible-point-sideload-{}-{}.sqlite",
        std::process::id(),
        seq
    ));
    std::fs::write(&temp_path, bytes)
        .map_err(|e| format!("gagal menyiapkan berkas sementara SQLite: {e}"))?;
    let _cleanup = TempSqliteFile(temp_path.clone());

    let mut out = String::new();
    {
        let conn = Connection::open_with_flags(
            &temp_path,
            OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
        )
        .map_err(|e| format!("gagal membuka berkas SQLite: {e}"))?;

        let mut tables_stmt = conn
            .prepare("SELECT name FROM sqlite_master WHERE type='table'")
            .map_err(|e| format!("gagal memeriksa tabel SQLite: {e}"))?;
        let tables: Vec<String> = tables_stmt
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();

        // Build optional lookup from `books` / `book` metadata table (used by OpenLP & MyBible).
        let mut book_id_map: HashMap<i64, &'static str> = HashMap::new();
        for tbl in tables.iter().filter(|t| {
            matches!(
                t.to_ascii_lowercase().as_str(),
                "books" | "book" | "book_names" | "bible_books"
            )
        }) {
            if let Ok(cols) = table_columns(&conn, tbl) {
                let key_col = find_col(&cols, &["book_number", "id", "book_id", "bnumber", "number"]);
                let ref_col = find_col(&cols, &["book_reference_id"]);
                let label_cols: Vec<&str> = ["osis", "usfm", "short_name", "abbreviation", "abbrev", "name", "long_name", "title"]
                    .iter()
                    .filter_map(|c| find_col(&cols, &[c]))
                    .collect();

                if let Some(kcol) = key_col {
                    let mut select_cols = vec![quote_ident(kcol)];
                    if let Some(rc) = ref_col {
                        select_cols.push(quote_ident(rc));
                    }
                    for lc in &label_cols {
                        select_cols.push(quote_ident(lc));
                    }
                    if select_cols.len() > 1 {
                        let sql = format!("SELECT {} FROM {}", select_cols.join(", "), quote_ident(tbl));
                        if let Ok(mut stmt) = conn.prepare(&sql) {
                            if let Ok(mut rows) = stmt.query([]) {
                                while let Ok(Some(row)) = rows.next() {
                                    let Some(id_val) = row.get_ref(0).ok().and_then(value_as_i64) else {
                                        continue;
                                    };
                                    let mut resolved = None;
                                    let mut col_idx = 1;
                                    if ref_col.is_some() {
                                        if let Some(ref_num) = row.get_ref(col_idx).ok().and_then(value_as_i64) {
                                            resolved = book_number_to_usfm(ref_num);
                                        }
                                        col_idx += 1;
                                    }
                                    while resolved.is_none() && col_idx < select_cols.len() {
                                        if let Some(label) = row.get_ref(col_idx).ok().and_then(value_as_string) {
                                            resolved = book_to_usfm(&label);
                                        }
                                        col_idx += 1;
                                    }
                                    if let Some(usfm) = resolved {
                                        book_id_map.entry(id_val).or_insert(usfm);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Locate the verses table (`verses`, `Bible`, etc.).
        let mut target_table: Option<(String, String, String, String, String)> = None;
        let preferred_order = ["verses", "bible", "verse", "scripture"];
        let mut ordered_tables: Vec<&String> = Vec::new();
        for p in preferred_order {
            if let Some(t) = tables.iter().find(|t| t.eq_ignore_ascii_case(p)) {
                ordered_tables.push(t);
            }
        }
        for t in &tables {
            if !ordered_tables.iter().any(|o| *o == t) {
                ordered_tables.push(t);
            }
        }

        for tbl in ordered_tables {
            let Ok(cols) = table_columns(&conn, tbl) else { continue };
            let Some(b_col) = find_col(&cols, &["book_number", "book_id", "book", "book_num", "bnumber", "id_book"]) else {
                continue;
            };
            let Some(c_col) = find_col(&cols, &["chapter", "chapter_number", "chap"]) else {
                continue;
            };
            let Some(v_col) = find_col(&cols, &["verse", "verse_number", "ver"]) else {
                continue;
            };
            let Some(t_col) = find_col(&cols, &["text", "scripture", "verse_text", "content"]) else {
                continue;
            };
            target_table = Some((
                tbl.clone(),
                b_col.to_string(),
                c_col.to_string(),
                v_col.to_string(),
                t_col.to_string(),
            ));
            break;
        }

        let Some((tbl, b_col, c_col, v_col, t_col)) = target_table else {
            return Err("skema tabel Alkitab di berkas SQLite tidak dikenali".into());
        };

        // Detect MyBible numbering (10..=730) vs standard 1..=66 numbering.
        let max_sql = format!(
            "SELECT MAX(CAST({} AS INTEGER)) FROM {}",
            quote_ident(&b_col),
            quote_ident(&tbl)
        );
        let is_mybible_num = conn
            .query_row(&max_sql, [], |r| r.get::<_, Option<i64>>(0))
            .ok()
            .flatten()
            .is_some_and(|max| max > 66);

        let query_sql = format!(
            "SELECT {}, {}, {}, {} FROM {}",
            quote_ident(&b_col),
            quote_ident(&c_col),
            quote_ident(&v_col),
            quote_ident(&t_col),
            quote_ident(&tbl)
        );
        let mut stmt = conn.prepare(&query_sql).map_err(|e| e.to_string())?;
        let mut rows = stmt.query([]).map_err(|e| e.to_string())?;

        while let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let book_usfm = match row.get_ref(0).map_err(|e| e.to_string())? {
                ValueRef::Integer(n) => book_id_map.get(&n).copied().or_else(|| {
                    if is_mybible_num {
                        mybible_number_to_usfm(n)
                    } else {
                        book_number_to_usfm(n)
                    }
                }),
                ValueRef::Text(b) => {
                    let s = String::from_utf8_lossy(b);
                    let trimmed = s.trim();
                    trimmed
                        .parse::<i64>()
                        .ok()
                        .and_then(|n| {
                            book_id_map.get(&n).copied().or_else(|| {
                                if is_mybible_num {
                                    mybible_number_to_usfm(n)
                                } else {
                                    book_number_to_usfm(n)
                                }
                            })
                        })
                        .or_else(|| book_to_usfm(trimmed))
                }
                _ => None,
            };

            let Some(usfm) = book_usfm else { continue };
            let Some(chap) = row.get_ref(1).ok().and_then(value_as_i64) else { continue };
            let Some(verse) = row.get_ref(2).ok().and_then(value_as_i64) else { continue };
            let Some(raw_text) = row.get_ref(3).ok().and_then(value_as_string) else { continue };
            let clean = clean_sqlite_verse_text(&raw_text);
            push_vpl_line(&mut out, usfm, chap, verse, &clean);
        }
    }

    if out.is_empty() {
        return Err("tidak ada ayat yang dapat diekstrak dari berkas SQLite".into());
    }
    Ok(out)
}

/// Writes a parsed translation into the database, replacing any earlier copy.
///
/// Progress is delivered through a callback rather than an `AppHandle` so the
/// whole import path can be exercised by a test with no Tauri runtime present.
pub fn import(
    on_progress: &dyn Fn(&str, u8),
    conn: &mut Connection,
    meta: &Translation,
    verses: &[ParsedVerse<'_>],
    size_bytes: i64,
) -> Result<i64, String> {
    on_progress("importing", 0);

    let tx = conn.transaction().map_err(|e| e.to_string())?;

    // Reinstalling must not double the rows, and the FTS index is keyed by the
    // rowids we are about to delete, so it has to be cleared first.
    tx.execute(
        "DELETE FROM verses_fts WHERE rowid IN (SELECT id FROM verses WHERE translation_id = ?1)",
        params![meta.id],
    )
    .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM verses WHERE translation_id = ?1", params![meta.id])
        .map_err(|e| e.to_string())?;

    tx.execute(
        "INSERT INTO translations
            (id, name, abbrev, language, language_name, license, year,
             verse_count, size_bytes, source_url, installed_at)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10, strftime('%s','now'))
         ON CONFLICT(id) DO UPDATE SET
            name=excluded.name, abbrev=excluded.abbrev, language=excluded.language,
            language_name=excluded.language_name, license=excluded.license,
            year=excluded.year, verse_count=excluded.verse_count,
            size_bytes=excluded.size_bytes, source_url=excluded.source_url,
            installed_at=excluded.installed_at",
        params![
            meta.id, meta.name, meta.abbrev, meta.language, meta.language_name,
            meta.license, meta.year, verses.len() as i64, size_bytes, meta.source_url
        ],
    )
    .map_err(|e| e.to_string())?;

    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO verses (translation_id, book_id, chapter, verse, text)
                 VALUES (?1,?2,?3,?4,?5)",
            )
            .map_err(|e| e.to_string())?;

        let step = (verses.len() / 20).max(1);
        for (i, v) in verses.iter().enumerate() {
            stmt.execute(params![meta.id, v.book_id, v.chapter, v.verse, v.text])
                .map_err(|e| e.to_string())?;
            if i % step == 0 {
                let percent = ((i * 100) / verses.len().max(1)).min(100) as u8;
                on_progress("importing", percent);
            }
        }
    }

    // Building the index once after the bulk insert is far cheaper than keeping
    // it in step through triggers on every one of ~31,000 rows.
    on_progress("indexing", 0);
    tx.execute(
        "INSERT INTO verses_fts(rowid, text)
         SELECT id, text FROM verses WHERE translation_id = ?1",
        params![meta.id],
    )
    .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;
    on_progress("done", 100);

    Ok(verses.len() as i64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_well_formed_lines() {
        let body = "GEN 1:1 Pada mulanya, Allah menciptakan langit dan bumi.\n\
                    REV 22:21 Anugerah Tuhan Yesus menyertai kamu semua. Amin.\n";
        let out = parse_vpl(body);
        assert_eq!(out.len(), 2);
        assert_eq!(out[0].book_id, "GEN");
        assert_eq!((out[0].chapter, out[0].verse), (1, 1));
        assert_eq!(out[1].book_id, "REV");
        assert_eq!((out[1].chapter, out[1].verse), (22, 21));
        assert!(out[1].text.starts_with("Anugerah"));
    }

    #[test]
    fn skips_blank_and_malformed_lines() {
        let body = "\nGEN 1:1 Ada isinya.\nnot a reference at all\nGEN 1:2 \nPSA 23:1 Tuhanlah Gembalaku.\n";
        let out = parse_vpl(body);
        assert_eq!(out.len(), 2);
        assert_eq!(out[0].book_id, "GEN");
        assert_eq!(out[1].book_id, "PSA");
    }

    #[test]
    fn keeps_colons_inside_verse_text() {
        let out = parse_vpl("JOH 3:16 Karena begini: Allah mengasihi dunia.\n");
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].text, "Karena begini: Allah mengasihi dunia.");
    }

    /// Builds a minimal zip in memory so the sideload path can be tested
    /// without a fixture file on disk.
    fn zip_with(name: &str, body: &str) -> Vec<u8> {
        use std::io::Write;
        let mut buffer = Cursor::new(Vec::new());
        {
            let mut writer = zip::ZipWriter::new(&mut buffer);
            writer
                .start_file(name, zip::write::SimpleFileOptions::default())
                .unwrap();
            writer.write_all(body.as_bytes()).unwrap();
            writer.finish().unwrap();
        }
        buffer.into_inner()
    }

    #[test]
    fn reads_a_sideloaded_plain_text_file() {
        let body = "JOH 3:16 Karena Allah mengasihi dunia.
";
        let text = read_local_pack(body.as_bytes(), "tb.txt").unwrap();
        let verses = parse_vpl(&text);
        assert_eq!(verses.len(), 1);
        assert_eq!(verses[0].book_id, "JHN");
    }

    #[test]
    fn reads_a_sideloaded_zip_by_sniffing_its_contents() {
        // Deliberately not named *_vpl.txt, and the archive extension is wrong,
        // because operators hand over whatever they happen to have.
        let archive = zip_with("my-bible.txt", "PHI 4:13 Segala perkara dapat kutanggung.
");
        let text = read_local_pack(&archive, "whatever.dat").unwrap();
        let verses = parse_vpl(&text);
        assert_eq!(verses.len(), 1);
        assert_eq!(verses[0].book_id, "PHP");
    }

    #[test]
    fn rejects_an_empty_sideload() {
        assert!(read_local_pack(b"   

", "empty.txt").is_err());
    }

    #[test]
    fn normalises_ebible_book_codes_to_usfm() {
        // eBible ships JOH/PHI/MAR/JAM where USFM says JHN/PHP/MRK/JAS. Storing
        // the source codes would hide John and Philippians from the navigator.
        let body = "JOH 3:16 Karena Allah mengasihi dunia.\n\
                    PHI 4:13 Segala perkara dapat kutanggung.\n\
                    MAR 1:1 Permulaan Injil.\n\
                    JAM 1:2 Anggaplah sebagai kebahagiaan.\n\
                    1JO 4:8 Allah adalah kasih.\n\
                    GEN 1:1 Pada mulanya.\n";
        let ids: Vec<_> = parse_vpl(body).into_iter().map(|v| v.book_id).collect();
        assert_eq!(ids, vec!["JHN", "PHP", "MRK", "JAS", "1JN", "GEN"]);
    }

    #[test]
    fn parses_zefania_xml_sideload() {
        let xml = r#"<?xml version="1.0" encoding="utf-8"?>
<XMLBIBLE biblename="TB">
  <BIBLEBOOK bnumber="1" bname="Kejadian">
    <CHAPTER cnumber="1">
      <VERS vnumber="1">Pada mulanya Allah menciptakan langit &amp; bumi.</VERS>
    </CHAPTER>
  </BIBLEBOOK>
  <BIBLEBOOK bnumber="43" bname="Yohanes">
    <CHAPTER cnumber="3">
      <VERS vnumber="16">Karena begitu besar kasih Allah<NOTE>catatan kaki</NOTE> akan dunia ini.</VERS>
    </CHAPTER>
  </BIBLEBOOK>
</XMLBIBLE>"#;

        let text = read_local_pack(xml.as_bytes(), "tb.xml").unwrap();
        let verses = parse_vpl(&text);
        assert_eq!(verses.len(), 2);
        assert_eq!((verses[0].book_id, verses[0].chapter, verses[0].verse), ("GEN", 1, 1));
        assert_eq!(verses[0].text, "Pada mulanya Allah menciptakan langit & bumi.");
        assert_eq!((verses[1].book_id, verses[1].chapter, verses[1].verse), ("JHN", 3, 16));
        assert_eq!(verses[1].text, "Karena begitu besar kasih Allah akan dunia ini.");
    }

    #[test]
    fn parses_osis_xml_container_and_milestone_sideload() {
        let xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<osis>
  <osisText>
    <header><work><title>Test</title></work></header>
    <div type="book" osisID="Gen">
      <chapter osisID="Gen.1">
        <verse osisID="Gen.1.1">In the <w>beginning</w> God created.</verse>
      </chapter>
    </div>
    <div type="book" osisID="John">
      <chapter osisID="John.3">
        <verse osisID="John.3.16" sID="John.3.16"/>For God so loved<note type="study">footnote</note> the world.<verse eID="John.3.16"/>
      </chapter>
    </div>
  </osisText>
</osis>"#;

        let text = read_local_pack(xml.as_bytes(), "osis.xml").unwrap();
        let verses = parse_vpl(&text);
        assert_eq!(verses.len(), 2);
        assert_eq!((verses[0].book_id, verses[0].chapter, verses[0].verse), ("GEN", 1, 1));
        assert_eq!(verses[0].text, "In the beginning God created.");
        assert_eq!((verses[1].book_id, verses[1].chapter, verses[1].verse), ("JHN", 3, 16));
        assert_eq!(verses[1].text, "For God so loved the world.");
    }

    #[test]
    fn parses_json_bible_formats() {
        // 1. Flat array of verse objects
        let flat = r#"[
            { "book": "Genesis", "chapter": 1, "verse": 1, "text": "Pada mulanya..." },
            { "book": "Yohanes", "chapter": 3, "verse": 16, "text": "Karena begitu besar kasih Allah..." }
        ]"#;
        let s1 = read_local_pack(flat.as_bytes(), "flat.json").unwrap();
        let v1 = parse_vpl(&s1);
        assert_eq!(v1.len(), 2);
        assert_eq!((v1[0].book_id, v1[0].chapter, v1[0].verse), ("GEN", 1, 1));
        assert_eq!((v1[1].book_id, v1[1].chapter, v1[1].verse), ("JHN", 3, 16));

        // 2. Nested { books: [...] }
        let nested_books = r#"{
            "books": [
                {
                    "id": "PHP",
                    "chapters": [
                        { "chapter": 4, "verses": [ { "verse": 13, "text": "Segala perkara dapat kutanggung." } ] }
                    ]
                }
            ]
        }"#;
        let s2 = read_local_pack(nested_books.as_bytes(), "books.json").unwrap();
        let v2 = parse_vpl(&s2);
        assert_eq!(v2.len(), 1);
        assert_eq!((v2[0].book_id, v2[0].chapter, v2[0].verse), ("PHP", 4, 13));

        // 3. Nested map { GEN: { "1": { "1": "..." } } }
        let nested_map = r#"{
            "GEN": { "1": { "1": "In the beginning." } },
            "JHN": { "3": { "16": "For God so loved." } }
        }"#;
        let s3 = read_local_pack(nested_map.as_bytes(), "map.json").unwrap();
        let v3 = parse_vpl(&s3);
        assert_eq!(v3.len(), 2);
        assert!(v3.iter().any(|v| v.book_id == "GEN" && v.chapter == 1 && v.verse == 1));
        assert!(v3.iter().any(|v| v.book_id == "JHN" && v.chapter == 3 && v.verse == 16));
    }

    #[test]
    fn parses_sqlite_bible_mybible_and_mysword_schemas() {
        let seq = SQLITE_TEMP_SEQ.fetch_add(1, Ordering::Relaxed);
        let tmp = std::env::temp_dir().join(format!("bible-point-test-{}-{}.sqlite", std::process::id(), seq));
        let _cleanup = TempSqliteFile(tmp.clone());

        {
            let conn = Connection::open(&tmp).unwrap();
            conn.execute_batch(
                "CREATE TABLE verses (book_number INTEGER, chapter INTEGER, verse INTEGER, text TEXT);
                 INSERT INTO verses VALUES (10, 1, 1, 'Pada <i>mulanya</i>.');
                 INSERT INTO verses VALUES (500, 3, 16, 'Karena begitu besar kasih Allah.');",
            )
            .unwrap();
        }

        let bytes = std::fs::read(&tmp).unwrap();
        let text = read_local_pack(&bytes, "tb.mybible").unwrap();
        let verses = parse_vpl(&text);
        assert_eq!(verses.len(), 2);
        assert_eq!((verses[0].book_id, verses[0].chapter, verses[0].verse), ("GEN", 1, 1));
        assert_eq!(verses[0].text, "Pada mulanya.");
        assert_eq!((verses[1].book_id, verses[1].chapter, verses[1].verse), ("JHN", 3, 16));
    }

    #[test]
    fn parses_zipped_xml_sideload() {
        let xml = r#"<XMLBIBLE><BIBLEBOOK bnumber="43"><CHAPTER cnumber="3"><VERS vnumber="16">Kasih Allah.</VERS></CHAPTER></BIBLEBOOK></XMLBIBLE>"#;
        let archive = zip_with("tb.xml", xml);
        let text = read_local_pack(&archive, "tb.zip").unwrap();
        let verses = parse_vpl(&text);
        assert_eq!(verses.len(), 1);
        assert_eq!((verses[0].book_id, verses[0].chapter, verses[0].verse), ("JHN", 3, 16));
    }
}
