import { playable } from '../../domain/media';
import type { Activity } from '../../domain/types';
import type { Plot } from '../layout';
import { Palette, PurposeColor } from '../palette';
import { ActivityProp, cast, type Cast } from './activity-prop';
import { MODELS } from './models';
import { FEET, icon, medal } from './models/medal';
import { Parts } from './parts';
import { PropColour } from './prop-shapes';
import type { Prop, PropContext } from './prop';

const casts = new Map<string, Cast>();

/** An activity's prop: the model of its kind (what plays is a video, whatever brings it), or the coin with its plugin's icon. */
export function createProp(a: Activity, plot: Plot, ctx: PropContext): Prop {
  const kind = playable(a) !== null ? 'video' : a.modname;
  const model = Object.hasOwn(MODELS, kind) ? MODELS[kind]! : null;
  const colour = PurposeColor[a.purpose] ?? Palette.pink;
  const coin = a.purpose === 'administration' ? PropColour.teal : colour;
  const key = model ? `${kind} ${colour}` : `medal ${colour} ${Object.hasOwn(FEET, a.purpose) ? a.purpose : ''}`;
  let made = casts.get(key);
  if (!made) {
    const [body, fine] = [new Parts(), new Parts()];
    const movers = model ? model(body, colour, fine) : medal(body, coin, fine, a.purpose);
    casts.set(key, (made = cast({ body, fine, movers }, colour)));
  }
  return new ActivityProp(model ? kind : 'medal', a, plot, ctx, made, model ? null : icon(ctx.signs.coin(a, coin), ctx.kit));
}
