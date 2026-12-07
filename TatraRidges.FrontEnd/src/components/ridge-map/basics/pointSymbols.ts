import { ConnectionPoints, MountainPoint } from "../../types"

export const PEAK = 1
export const PASS = 2

export const SYMBOL_SIZE = 20

// On a touch screen (coarse pointer) the symbols are drawn larger and a tap
// finds the nearest point within a finger's reach (44 px across).
export const TOUCH_SYMBOL_SCALE = 1.25
export const TOUCH_HIT_RADIUS = 22

const SYMBOL_COLOR = "#222"

// Ridge direction at every point in screen degrees (0 = east, clockwise),
// averaged over its ridges as axes: doubled angles make a ridge leaving
// to the west the same direction as one leaving to the east.
export const ridgeAngles = (connections: ConnectionPoints[]) => {
	const sums = new Map<number, { x: number; y: number }>()

	const add = (from: MountainPoint, to: MountainPoint) => {
		const dx =
			(to.longitude - from.longitude) *
			Math.cos((from.latitude * Math.PI) / 180)
		const dy = from.latitude - to.latitude
		if (dx === 0 && dy === 0) {
			return
		}
		const angle = 2 * Math.atan2(dy, dx)
		const sum = sums.get(from.id) ?? { x: 0, y: 0 }
		sum.x += Math.cos(angle)
		sum.y += Math.sin(angle)
		sums.set(from.id, sum)
	}

	for (const c of connections) {
		add(c.point1, c.point2)
		add(c.point2, c.point1)
	}

	const angles = new Map<number, number>()
	sums.forEach((sum, id) => {
		// + 0 turns -0 into 0
		angles.set(id, Math.round((Math.atan2(sum.y, sum.x) * 90) / Math.PI) + 0)
	})

	return angles
}

// The symbols are drawn in a 20 × 20 box: as SVG in the point search list,
// on the canvas on the map (PointSymbolsLayer.tsx).
const PEAK_PATH = "M10 2.5L18 16.5H2Z"

// Drawn for a ridge running east-west: the arcs stand on the ridge
// on both sides of the pass.
const PASS_PATH = "M5 3Q9.5 10 5 17M15 3Q10.5 10 15 17"

// A circle of radius 6 in the middle of the box
const OTHER_PATH = "M16 10A6 6 0 0 1 4 10A6 6 0 0 1 16 10Z"

export const passSvg = (color: string) =>
	`<path d="${PASS_PATH}" fill="none" stroke="white" stroke-width="5" stroke-linecap="round"/>
<path d="${PASS_PATH}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>`

export const peakSvg = (color: string) =>
	`<path d="${PEAK_PATH}" fill="${color}" stroke="white" stroke-width="1.5" stroke-linejoin="round"/>`

export const otherSvg = (color: string) =>
	`<circle cx="10" cy="10" r="6" fill="none" stroke="white" stroke-width="5"/>
<circle cx="10" cy="10" r="6" fill="none" stroke="${color}" stroke-width="2.5"/>`

// Only a pass turns, along its ridge (degrees, clockwise).
export const symbolRotation = (pointTypeId: number, ridgeAngle: number) =>
	pointTypeId === PASS ? ridgeAngle : 0

// Created on first use: Path2D is missing in the test environment.
const paths = new Map<string, Path2D>()
const path = (d: string) => {
	let result = paths.get(d)
	if (result === undefined) {
		result = new Path2D(d)
		paths.set(d, result)
	}
	return result
}

// Draws a point's symbol centred at (x, y), as the SVG symbols above look.
export const drawPointSymbol = (
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	pointTypeId: number,
	rotation: number,
	scale = 1
) => {
	ctx.save()
	ctx.translate(x, y)
	if (rotation !== 0) {
		ctx.rotate((rotation * Math.PI) / 180)
	}
	if (scale !== 1) {
		ctx.scale(scale, scale)
	}
	ctx.translate(-SYMBOL_SIZE / 2, -SYMBOL_SIZE / 2)
	ctx.lineCap = "round"
	ctx.lineJoin = "round"
	if (pointTypeId === PEAK) {
		const peak = path(PEAK_PATH)
		ctx.fillStyle = SYMBOL_COLOR
		ctx.fill(peak)
		ctx.strokeStyle = "white"
		ctx.lineWidth = 1.5
		ctx.stroke(peak)
	} else {
		const symbol = path(pointTypeId === PASS ? PASS_PATH : OTHER_PATH)
		ctx.strokeStyle = "white"
		ctx.lineWidth = 5
		ctx.stroke(symbol)
		ctx.strokeStyle = SYMBOL_COLOR
		ctx.lineWidth = 2.5
		ctx.stroke(symbol)
	}
	ctx.restore()
}
