import { CSSProperties } from "react"
import { Tooltip as ReactTooltip } from "react-tooltip"

const style: CSSProperties = {
	backgroundColor: "aliceblue",
	color: "black",
	textAlign: "left",
	// Keeps the line breaks of multi-line content such as route warnings.
	whiteSpace: "pre-line",
	zIndex: 2000,
}

// A touch screen has no hover: a tap left the tooltip over the button.
const touchScreen = () =>
	typeof window.matchMedia === "function" &&
	window.matchMedia("(pointer: coarse)").matches

// One tooltip for the whole app: elements opt in with
// data-tooltip-id="tooltip" and data-tooltip-content. None on a touch screen.
const Tooltip: React.FC = () => {
	if (touchScreen()) {
		return null
	}
	return (
		<ReactTooltip
			id='tooltip'
			place='left'
			delayShow={300}
			opacity={1}
			border='1px solid gray'
			style={style}
		/>
	)
}

export default Tooltip
