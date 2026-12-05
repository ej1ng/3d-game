export type Box = { w: number; h: number; d: number }
export type FacePoint = { x: number; y: number }

export function unfoldedPath(box: Box, start: FacePoint, end: FacePoint) {
  const from = -(box.h - start.y)
  const to = box.d + (box.h - end.y)
  const at = (v: number) => start.x + ((end.x - start.x) * (v - from)) / (to - from)
  return { length: Math.hypot(end.x - start.x, to - from), front: at(0), back: at(box.d) }
}

export function pathLength(box: Box, start: FacePoint, end: FacePoint, front: number, back: number) {
  return (
    Math.hypot(front - start.x, box.h - start.y) +
    Math.hypot(back - front, box.d) +
    Math.hypot(end.x - back, box.h - end.y)
  )
}

export function sideLength(box: Box, start: FacePoint, end: FacePoint) {
  return Math.min(
    ...[1, -1].map((side) =>
      Math.hypot(box.w / 2 - side * start.x + box.d + box.w / 2 - side * end.x, end.y - start.y),
    ),
  )
}
