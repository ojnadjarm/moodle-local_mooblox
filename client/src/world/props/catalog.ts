import { playable } from '../../domain/media';
import type { Activity } from '../../domain/types';
import type { Plot } from '../layout';
import { Palette, PurposeColor } from '../palette';
import { ActivityProp } from './activity-prop';
import { MODELS } from './models';
import { medal } from './models/medal';
import { Parts } from './parts';
import { PropColour } from './prop-shapes';
import type { Prop, PropContext } from './prop';

/** An activity's prop: the model of its kind (what plays is a video, whatever brings it), or the coin with its plugin's icon. */
export function createProp(a: Activity, plot: Plot, ctx: PropContext): Prop {
  const kind = playable(a) !== null ? 'video' : a.modname;
  const model = Object.hasOwn(MODELS, kind) ? MODELS[kind]! : null;
  const body = new Parts();
  const colour = PurposeColor[a.purpose] ?? Palette.pink;
  const coin = a.purpose === 'administration' ? PropColour.teal : colour;
  const movers = model ? model(body, colour) : medal(body, coin, a.purpose, ctx.signs.coin(a, coin), ctx.kit);
  return new ActivityProp(model ? kind : 'medal', a, plot, ctx, { body, movers });
}
