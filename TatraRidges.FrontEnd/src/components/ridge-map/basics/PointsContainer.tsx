import PointSymbolsLayer from "./PointSymbolsLayer"
import { MountainPoints } from "../../types"
import MarkersPoints from "./MarkersPoints"
import React from "react"

const PointsContainer: React.FC<MountainPoints> = props => {
	if (props.points.length > 0) {
		return (
			<>
				<PointSymbolsLayer points={props.points} />
				<MarkersPoints />
			</>
		)
	} else {
		return <></>
	}
}

export default React.memo(PointsContainer)
