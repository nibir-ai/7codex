//! Shared reading, camera and discovery logic for Android and web.
mod recommendations;
const CAPACITY: usize = 8192;
static mut BUFFER: [u8; CAPACITY] = [0; CAPACITY];

// Paper mode uses luminance percentiles from the photographed page, so cream
// paper and dimmer exposures can both produce a legible light background.
fn luminance(pixel: &[u8]) -> u32 {
    (77 * pixel[0] as u32 + 150 * pixel[1] as u32 + 29 * pixel[2] as u32) >> 8
}

#[no_mangle]
pub extern "C" fn paper_levels(len: usize) -> u32 {
    let mut histogram = [0u32; 256];
    let pixels = input(len).chunks_exact(4);
    let count = pixels.len() as u32;
    for pixel in pixels {
        histogram[luminance(pixel) as usize] += 1;
    }
    let percentile = |percent: u32| -> u32 {
        let mut seen = 0;
        for (level, &n) in histogram.iter().enumerate() {
            seen += n;
            if seen * 100 >= count * percent {
                return level as u32;
            }
        }
        255
    };
    let dark = percentile(2);
    let light = percentile(96);
    if light.saturating_sub(dark) < 48 {
        return 255;
    }
    (dark << 8) | light
}

#[no_mangle]
pub extern "C" fn paper_row(len: usize, levels: u32) {
    let dark = (levels >> 8) & 255;
    let range = (levels & 255).saturating_sub(dark).max(1);
    let bytes = unsafe { std::slice::from_raw_parts_mut(input_buffer(), len.min(CAPACITY)) };
    for pixel in bytes.chunks_exact_mut(4) {
        let gray = (luminance(pixel).saturating_sub(dark) * 255 / range).min(255) as u8;
        pixel[..3].fill(gray);
    }
}

#[no_mangle]
pub extern "C" fn input_buffer() -> *mut u8 {
    std::ptr::addr_of_mut!(BUFFER).cast::<u8>()
}

fn input(len: usize) -> &'static [u8] {
    // The UI writes synchronously and never calls these exports from multiple threads.
    unsafe { std::slice::from_raw_parts(input_buffer(), len.min(CAPACITY)) }
}

fn check_digit(first: &[u8]) -> u8 {
    let sum: u32 = first
        .iter()
        .enumerate()
        .map(|(i, &v)| v as u32 * if i % 2 == 0 { 1 } else { 3 })
        .sum();
    ((10 - sum % 10) % 10) as u8
}

fn valid_book(digits: &[u8; 13]) -> bool {
    digits[0..2] == [9, 7]
        && matches!(digits[2], 8 | 9)
        && digits[0..4] != [9, 7, 9, 0]
        && check_digit(&digits[..12]) == digits[12]
}

fn number(digits: &[u8; 13]) -> f64 {
    digits.iter().fold(0f64, |v, &n| v * 10.0 + n as f64)
}

#[no_mangle]
pub extern "C" fn normalize_isbn(len: usize) -> f64 {
    let mut digits = [0u8; 13];
    let mut count = 0;
    for &b in input(len) {
        if b == b'-' || b.is_ascii_whitespace() {
            continue;
        }
        if count >= 13 {
            return 0.0;
        }
        digits[count] = match b {
            b'0'..=b'9' => b - b'0',
            b'X' | b'x' if count == 9 => 10,
            _ => return 0.0,
        };
        count += 1;
    }
    if count == 10 {
        let sum: usize = digits[..10]
            .iter()
            .enumerate()
            .map(|(i, &d)| (10 - i) * d as usize)
            .sum();
        if sum % 11 != 0 {
            return 0.0;
        }
        digits.copy_within(0..9, 3);
        digits[..3].copy_from_slice(&[9, 7, 8]);
        digits[12] = check_digit(&digits[..12]);
    } else if count != 13 || digits.contains(&10) {
        return 0.0;
    }
    if valid_book(&digits) {
        number(&digits)
    } else {
        0.0
    }
}

// EAN-13 left/right symbol widths, in modules. G symbols reverse the L widths.
const WIDTHS: [[u8; 4]; 10] = [
    [3, 2, 1, 1],
    [2, 2, 2, 1],
    [2, 1, 2, 2],
    [1, 4, 1, 1],
    [1, 1, 3, 2],
    [1, 2, 3, 1],
    [1, 1, 1, 4],
    [1, 3, 1, 2],
    [1, 2, 1, 3],
    [3, 1, 1, 2],
];
const PARITY: [u8; 10] = [0, 11, 13, 14, 19, 25, 28, 21, 22, 26];

fn match_digit(runs: &[u16], allow_g: bool) -> Option<(u8, bool)> {
    let module = runs.iter().sum::<u16>() as f32 / 7.0;
    let mut best = (f32::INFINITY, 0, false);
    for (d, widths) in WIDTHS.iter().enumerate() {
        for g in 0..=allow_g as usize {
            let error: f32 = runs
                .iter()
                .enumerate()
                .map(|(i, &r)| {
                    (r as f32 / module - widths[if g == 1 { 3 - i } else { i }] as f32).powi(2)
                })
                .sum();
            if error < best.0 {
                best = (error, d as u8, g == 1);
            }
        }
    }
    (best.0 < 2.2).then_some((best.1, best.2))
}

fn decode_runs(r: &[u16]) -> Option<f64> {
    let module = r.iter().map(|&x| x as f32).sum::<f32>() / 95.0;
    if module < 0.9 {
        return None;
    }
    for idx in [0, 1, 2, 27, 28, 29, 30, 31, 56, 57, 58] {
        if (r[idx] as f32 / module - 1.0).abs() > 0.82 {
            return None;
        }
    }
    let mut d = [0u8; 13];
    let mut parity = 0;
    for i in 0..6 {
        let (n, g) = match_digit(&r[3 + i * 4..7 + i * 4], true)?;
        parity = (parity << 1) | g as u8;
        d[i + 1] = n;
        d[i + 7] = match_digit(&r[32 + i * 4..36 + i * 4], false)?.0;
    }
    d[0] = PARITY.iter().position(|&p| p == parity)? as u8;
    valid_book(&d).then(|| number(&d))
}

#[no_mangle]
pub extern "C" fn scan_line(len: usize) -> f64 {
    let pixels = input(len);
    if pixels.len() < 95 {
        return 0.0;
    }
    let min = *pixels.iter().min().unwrap() as u16;
    let max = *pixels.iter().max().unwrap() as u16;
    if max - min < 32 {
        return 0.0;
    }
    let mut runs = [0u16; CAPACITY];
    for ratio in [50, 38, 62] {
        let threshold = min + (max - min) * ratio / 100;
        let first_dark = (pixels[0] as u16) < threshold;
        let mut dark = first_dark;
        let mut end = 0;
        for &pixel in pixels {
            let next = (pixel as u16) < threshold;
            if dark != next {
                end += 1;
                dark = next;
            }
            runs[end] += 1;
        }
        let widths = &mut runs[..=end];
        let last_dark = dark;
        for (direction, starts_dark) in [first_dark, last_dark].iter().enumerate() {
            if direction == 1 {
                widths.reverse();
            }
            for i in ((!*starts_dark) as usize..widths.len().saturating_sub(58)).step_by(2) {
                if let Some(isbn) = decode_runs(&widths[i..i + 59]) {
                    return isbn;
                }
            }
        }
        widths.fill(0);
    }
    0.0
}

// One byte per civil day, ending today. A streak remains active through yesterday.
#[no_mangle]
pub extern "C" fn reading_streak(len: usize, longest: bool) -> usize {
    let days = input(len);
    let mut run = 0;
    let mut best = 0;
    for &day in days.iter().take(if !longest && days.last() == Some(&0) {
        days.len() - 1
    } else {
        days.len()
    }) {
        run = if day == 0 { 0 } else { run + 1 };
        best = best.max(run);
    }
    if longest {
        best
    } else {
        run
    }
}
