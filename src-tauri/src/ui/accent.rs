use slint::Color;

pub(super) fn parse(input: &str) -> Option<Color> {
    let code = input.trim();
    let code = code.strip_prefix('#').unwrap_or(code);
    if code.len() != 6 || !code.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let rgb = u32::from_str_radix(code, 16).ok()?;
    Some(Color::from_rgb_u8(
        (rgb >> 16) as u8,
        (rgb >> 8) as u8,
        rgb as u8,
    ))
}

pub(super) fn hex(color: Color) -> String {
    format!(
        "#{:02X}{:02X}{:02X}",
        color.red(),
        color.green(),
        color.blue()
    )
}

// Pick the higher-contrast foreground for the exact user-selected background.
pub(super) fn ink(color: Color) -> Color {
    let linear = |v: u8| {
        let c = f64::from(v) / 255.0;
        if c <= 0.04045 {
            c / 12.92
        } else {
            ((c + 0.055) / 1.055).powf(2.4)
        }
    };
    let lum = 0.2126 * linear(color.red())
        + 0.7152 * linear(color.green())
        + 0.0722 * linear(color.blue());
    let v = if lum > 0.179 { 0 } else { 255 };
    Color::from_rgb_u8(v, v, v)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn custom_accent_roundtrips_and_presets_stay_presets() {
        assert_eq!(hex(parse(" #e42Fa0 ").unwrap()), "#E42FA0");
        assert_eq!(hex(parse("00ff01").unwrap()), "#00FF01");
        for invalid in [
            "cobalt",
            "signal",
            "moss",
            "123",
            "##abcd",
            "#abcdff11",
            "ğğğ",
        ] {
            assert!(parse(invalid).is_none());
        }
    }

    #[test]
    fn button_label_contrasts_with_accent() {
        assert_eq!(hex(ink(parse("FFFF00").unwrap())), "#000000");
        assert_eq!(hex(ink(parse("000075").unwrap())), "#FFFFFF");
    }
}
