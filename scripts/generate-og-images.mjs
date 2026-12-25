/**
 * OG Image 生成脚本
 * 直接复用 COURSE_DATA 为每个课程页面生成 1200x630 的 OG 图片
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { COURSE_DATA } from '../src/config/courseData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DIST_DIR = join(__dirname, '..', 'dist');
const OG_DIR = join(DIST_DIR, 'og');

const WIDTH = 1200;
const HEIGHT = 630;

async function loadFont() {
  const fontUrl =
    'https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/latin-400-normal.woff';
  console.log('[og] Fetching font from CDN...');
  const response = await fetch(fontUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch font: ${response.status} ${response.statusText}`);
  }
  return await response.arrayBuffer();
}

export function createOgTemplate(title, subtitle) {
  const contentChildren = [
    {
      type: 'div',
      props: {
        style: {
          fontSize: '48px',
          fontWeight: 400,
          color: '#ffffff',
          textAlign: 'center',
          lineHeight: 1.3,
          maxWidth: '1000px',
        },
        children: title,
      },
    },
  ];

  if (subtitle) {
    contentChildren.push({
      type: 'div',
      props: {
        style: {
          fontSize: '24px',
          fontWeight: 400,
          color: '#94a3b8',
          textAlign: 'center',
          lineHeight: 1.4,
        },
        children: subtitle,
      },
    });
  }

  return {
    type: 'div',
    props: {
      style: {
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        padding: '60px 80px',
      },
      children: [
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flex: 1,
              gap: '24px',
            },
            children: contentChildren,
          },
        },
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              marginTop: '20px',
            },
            children: [
              {
                type: 'div',
                props: {
                  style: {
                    display: 'flex',
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #06b6d4, #8b5cf6)',
                  },
                },
              },
              {
                type: 'div',
                props: {
                  style: {
                    display: 'flex',
                    fontSize: '20px',
                    color: '#64748b',
                  },
                  children: 'Get Started with Web3',
                },
              },
            ],
          },
        },
      ],
    },
  };
}

function svgToPng(svg) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: WIDTH },
  });
  return resvg.render().asPng();
}

export async function generateOgImages(modules = COURSE_DATA) {
  const totalLessons = modules.reduce((sum, m) => sum + m.lessons.length, 0);
  console.log(`[og] Found ${modules.length} modules with ${totalLessons} lessons`);

  const fontData = await loadFont();
  const fonts = [
    {
      name: 'Inter',
      data: fontData,
      weight: 400,
      style: 'normal',
    },
  ];

  mkdirSync(OG_DIR, { recursive: true });

  let generated = 0;

  const defaultTemplate = createOgTemplate(
    'Get Started with Web3',
    'Web3 & Bitcoin Interactive Learning Platform'
  );
  const defaultSvg = await satori(defaultTemplate, {
    width: WIDTH,
    height: HEIGHT,
    fonts,
  });
  writeFileSync(join(OG_DIR, 'default.png'), svgToPng(defaultSvg));
  generated++;
  console.log('  [ok] default.png');

  for (const mod of modules) {
    for (const lesson of mod.lessons) {
      const filename = `${mod.id}-${lesson.id}.png`;
      const template = createOgTemplate(lesson.title || `Lesson ${lesson.id}`, mod.title || mod.id);
      const svg = await satori(template, {
        width: WIDTH,
        height: HEIGHT,
        fonts,
      });
      writeFileSync(join(OG_DIR, filename), svgToPng(svg));
      generated++;
      console.log(`  [ok] ${filename}`);
    }
  }

  console.log(`\n[og] Done: ${generated} images generated in dist/og/`);
}

if (process.argv[1] === __filename) {
  generateOgImages().catch((err) => {
    console.error('[og] Fatal error:', err);
    process.exit(1);
  });
}
