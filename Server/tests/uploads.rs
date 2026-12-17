//! Crops an animated GIF and compares the frames with the ones that a browser would show.
use gif::{DecodeOptions, DisposalMethod, Encoder, Frame, Repeat};
use nihongotracker::uploads::{crop_gif, Crop};

const COLORS: [u8; 12] = [255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0];

fn frame(area: [u16; 4], color: u8, dispose: DisposalMethod) -> Frame<'static> {
    let [left, top, width, height] = area;
    let buffer = vec![color; usize::from(width) * usize::from(height)].into();
    Frame { left, top, width, height, buffer, dispose, delay: 7, ..Frame::default() }
}

fn animation() -> Vec<u8> {
    let mut bytes = Vec::new();
    let mut encoder = Encoder::new(&mut bytes, 10, 8, &COLORS).unwrap();
    encoder.set_repeat(Repeat::Infinite).unwrap();
    encoder.write_frame(&frame([0, 0, 10, 8], 0, DisposalMethod::Keep)).unwrap();
    encoder.write_frame(&frame([2, 1, 5, 4], 1, DisposalMethod::Background)).unwrap();
    encoder.write_frame(&frame([0, 0, 2, 2], 2, DisposalMethod::Keep)).unwrap();
    encoder.write_frame(&frame([4, 3, 6, 5], 2, DisposalMethod::Keep)).unwrap();
    drop(encoder);
    bytes
}

/// Draws all frames. `None` is a transparent pixel.
fn draw(bytes: &[u8]) -> (usize, Vec<Vec<Option<[u8; 3]>>>) {
    let mut decoder = DecodeOptions::new().read_info(bytes).unwrap();
    let (width, height) = (usize::from(decoder.width()), usize::from(decoder.height()));
    let palette = decoder.global_palette().unwrap().to_vec();
    let mut canvas = vec![None; width * height];
    let mut shown = Vec::new();
    while let Some(frame) = decoder.read_next_frame().unwrap() {
        assert_eq!(frame.delay, 7);
        let palette = frame.palette.as_ref().unwrap_or(&palette);
        let cells: Vec<usize> = (0..frame.buffer.len())
            .map(|index| {
                let (row, column) = (index / usize::from(frame.width), index % usize::from(frame.width));
                (row + usize::from(frame.top)) * width + column + usize::from(frame.left)
            })
            .collect();
        for (cell, color) in cells.iter().zip(frame.buffer.iter()) {
            if frame.transparent != Some(*color) {
                let start = usize::from(*color) * 3;
                canvas[*cell] = Some([palette[start], palette[start + 1], palette[start + 2]]);
            }
        }
        shown.push(canvas.clone());
        if frame.dispose == DisposalMethod::Background {
            cells.iter().for_each(|cell| canvas[*cell] = None);
        }
    }
    assert_eq!(decoder.repeat(), Repeat::Infinite);
    (width, shown)
}

#[test]
fn keeps_the_pixels_and_times_of_a_cropped_gif() {
    let source = animation();
    let crop = Crop::parse(r#"{"x":3,"y":2,"width":6.2,"height":5}"#, "avatarCrop").unwrap();
    let (width, frames) = draw(&crop_gif(&source, crop).unwrap());
    let (_, originals) = draw(&source);
    assert_eq!((width, frames.len()), (6, 4));
    for (index, (frame, original)) in frames.iter().zip(&originals).enumerate() {
        let expected: Vec<_> = (2..7).flat_map(|row| original[row * 10 + 3..row * 10 + 9].to_vec()).collect();
        assert_eq!(*frame, expected, "frame {index}");
    }
}

#[test]
fn refuses_wrong_crops() {
    let parse = |text: &str| Crop::parse(text, "avatarCrop").map_err(|error| error.code);
    assert_eq!(parse("{").unwrap_err(), "upload.fieldInvalidJson");
    assert_eq!(parse(r#"{"x":"a"}"#).unwrap_err(), "upload.fieldNotFinite");
    assert_eq!(parse(r#"{"x":-1,"y":0,"width":1,"height":1}"#).unwrap_err(), "upload.fieldNegative");
    assert_eq!(parse(r#"{"x":0,"y":0,"width":0,"height":1}"#).unwrap_err(), "upload.fieldDimensionsPositive");
    let outside = parse(r#"{"x":5,"y":0,"width":6,"height":1}"#).unwrap();
    assert_eq!(crop_gif(&animation(), outside).unwrap_err().code, "upload.cropOutOfBounds");
    let inside = parse(r#"{"x":0,"y":0,"width":1,"height":1}"#).unwrap();
    assert_eq!(crop_gif(b"not a gif", inside).unwrap_err().code, "upload.gifCropFailed");
}
