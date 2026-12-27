import { Chart } from 'chart.js';
import { toCanvas } from 'html-to-image';
import { inlineExportImages, TRANSPARENT_PIXEL } from './exportImages';

const SCALE = 2;
/** Browsers draw nothing on a larger canvas. */
const MAX_SIDE = 16_000;

export interface PictureTexts {
  title: string;
  /** What the chart alone does not say, such as the language and the period. */
  details: string[];
  /** The last line of the picture. */
  source: string;
}

/** Such as "speed-by-hour-of-the-day-2026-12-27.png". */
export function pictureFileName(title: string, today: string): string {
  const name = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');
  return `${name || 'chart'}-${today}.png`;
}

/** A copy of a canvas. A chart is drawn again for it, because the screen can have fewer pixels. */
function copyCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement('canvas');
  copy.style.cssText = canvas.style.cssText;
  copy.className = canvas.className;
  const paint = () => {
    copy.width = canvas.width;
    copy.height = canvas.height;
    copy.getContext('2d')?.drawImage(canvas, 0, 0);
  };
  const chart = Chart.getChart(canvas);
  if (!chart) {
    paint();
    return copy;
  }
  const options = chart.options as { devicePixelRatio?: number };
  const redraw = () => {
    chart.resize();
    chart.draw();
  };
  options.devicePixelRatio = SCALE;
  redraw();
  paint();
  delete options.devicePixelRatio;
  redraw();
  return copy;
}

/** A copy of a `<progress>`, whose colors do not reach the picture. */
function copyBar(bar: HTMLProgressElement): HTMLElement {
  const { color, backgroundColor, height, opacity } = getComputedStyle(bar);
  const copy = document.createElement('div');
  copy.style.cssText = `flex: 1; overflow: hidden; border-radius: 999px; height: ${height}; opacity: ${opacity}; background-color: ${backgroundColor}`;
  const value = document.createElement('div');
  value.style.cssText = `height: 100%; border-radius: 999px; width: ${Math.max(0, bar.position) * 100}%; background-color: ${color}`;
  copy.append(value);
  return copy;
}

/** The pixels that a scrolling part hides on its side. */
const hiddenWidth = (card: HTMLElement) =>
  Math.max(
    0,
    ...[...card.querySelectorAll<HTMLElement>('.overflow-x-auto')].map(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth),
  );

function line(text: string, className: string) {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

/** A copy of a card outside the window, with its texts and without its controls. */
function pictureOf(card: HTMLElement, { title, details, source }: PictureTexts): HTMLElement {
  const copy = card.cloneNode(true) as HTMLElement;
  const canvases = [...card.querySelectorAll('canvas')];
  [...copy.querySelectorAll('canvas')].forEach((canvas, index) => canvas.replaceWith(copyCanvas(canvases[index])));
  const bars = [...card.querySelectorAll('progress')];
  [...copy.querySelectorAll('progress')].forEach((bar, index) => bar.replaceWith(copyBar(bars[index])));
  // A choice with `aria-pressed` says what the chart shows. The other `btn` buttons only do something on the page.
  copy.querySelectorAll('[data-no-picture], .btn:not([aria-pressed])').forEach((control) => control.remove());
  copy.querySelectorAll<HTMLElement>('.overflow-x-auto').forEach((part) => {
    part.style.overflow = 'visible';
  });

  const picture = document.createElement('div');
  picture.className = 'space-y-3 bg-base-200 p-6 text-base-content';
  const hasTitle = [...copy.querySelectorAll('h2, h3')].some(({ textContent }) => textContent?.trim() === title);
  if (!hasTitle) picture.append(line(title, 'text-xl font-bold'));
  if (details.length) picture.append(line(details.join(' · '), 'text-sm text-base-content/80'));
  picture.append(copy, line(source, 'text-right text-xs text-base-content/70'));

  const frame = document.createElement('div');
  frame.inert = true;
  frame.setAttribute('aria-hidden', 'true');
  // The library cuts shadows and rings at the edge of an element.
  frame.className =
    'pointer-events-none fixed top-0 left-[-20000px] **:animate-none! **:transition-none! **:[box-shadow:none]!';
  frame.style.width = `${card.offsetWidth + hiddenWidth(card) + 48}px`;
  frame.append(picture);
  document.body.append(frame);
  return picture;
}

/** The picture of a card with a chart, as PNG. */
export async function takePicture(card: HTMLElement, texts: PictureTexts): Promise<Blob> {
  const picture = pictureOf(card, texts);
  try {
    const release = await inlineExportImages(picture);
    const { width, height, left, top } = picture.getBoundingClientRect();
    const pixelRatio = Math.min(SCALE, MAX_SIDE / Math.max(width, height));
    const charts = [...picture.querySelectorAll('canvas')];
    const render = () =>
      toCanvas(picture, {
        pixelRatio,
        imagePlaceholder: TRANSPARENT_PIXEL,
        filter: (node) => !(node instanceof HTMLCanvasElement),
      });
    const image = await render()
      // WebKit leaves out images that it draws for the first time.
      .then((first) => (picture.querySelector('img') ? render() : first))
      .finally(release);
    const context = image.getContext('2d');
    if (!context) throw new Error('No canvas');
    context.setTransform(image.width / width, 0, 0, image.height / height, 0, 0);
    // WebKit also leaves out a chart in the copy of the page, so the charts come after it.
    for (const chart of charts) {
      const place = chart.getBoundingClientRect();
      if (chart.width && chart.height) context.drawImage(chart, place.left - left, place.top - top, place.width, place.height);
    }
    return await new Promise<Blob>((resolve, reject) =>
      image.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/png'),
    );
  } finally {
    picture.parentElement?.remove();
  }
}
