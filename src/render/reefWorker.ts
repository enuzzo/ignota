import { whole } from '../slices';
import { shapePlace, type ShapeOrder } from './reefShape';

/** Draws the rock away from the thread that draws the animal. */
const here = self as unknown as { onmessage: (e: MessageEvent<{ id: number; order: ShapeOrder }>) => void; postMessage(data: unknown, transfer: Transferable[]): void };
here.onmessage = ({ data: { id, order } }) => {
  const shape = whole(shapePlace(order));
  here.postMessage({ id, shape }, [shape.position.buffer, shape.normal.buffer, shape.paint.buffer, shape.bake.buffer, shape.index.buffer, shape.height.buffer]);
};
