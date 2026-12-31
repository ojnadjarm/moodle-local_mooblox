/** Half the quay's width (m): the plaza ports are the wider ones. */
export function quayHalf(big: boolean): number {
  return big ? 9.6 : 8.6;
}

/** Where the quay's back edge lies `v` m aside of the axis of a port on an island of `radius`: under the lawn's rim. */
export function quayBack(radius: number, v: number): number {
  return Math.sqrt(radius * radius - v * v) - radius - 0.5;
}
