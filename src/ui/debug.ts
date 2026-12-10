import GUI from 'lil-gui';
import { look } from '../creature/material';
import { sway } from '../motion/sway';
import { post } from '../render/pipeline';
import { fill, key, renderer, rim, scene } from '../render/stage';

/** Tuning panel, only behind `?debug`. */
export function initDebug() {
  const gui = new GUI({ title: 'ignota' });
  gui.close();
  const light = gui.addFolder('light');
  light.add(key, 'intensity', 0, 10).name('key');
  light.add(rim, 'intensity', 0, 10).name('rim');
  light.add(fill, 'intensity', 0, 2).name('fill');
  light.add(scene, 'environmentIntensity', 0, 2).name('environment');
  light.add(renderer, 'toneMappingExposure', 0.2, 3).name('exposure');
  light.add(key.shadow, 'radius', 0, 12).name('shadow softness');
  const flesh = gui.addFolder('flesh');
  flesh.add(look.translucency, 'value', 0, 4).name('translucency');
  flesh.add(look.wet, 'value', 0, 1).name('wet');
  const motion = gui.addFolder('motion');
  motion.add(sway.flex, 'value', 0, 1.5).name('coat flex');
  const film = gui.addFolder('film');
  film.add(post.grain, 'value', 0, 0.15).name('grain');
  film.add(post.vignette, 'value', 0, 1).name('vignette');
}
