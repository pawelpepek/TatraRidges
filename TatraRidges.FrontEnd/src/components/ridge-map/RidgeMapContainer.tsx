import MountainMap from "./basics/MountainMap"
import RidgesLinesContainer from "./RidgesLinesContainer"
import RidgesPointsContainer from "./RidgesPointsContainer"
import RouteFit from "./RouteFit"
import MapResize from "./MapResize"
import PointFocus from "./PointFocus"
import DataAttribution from "./DataAttribution"
import React, { Suspense } from "react"

// Drawing ridge lines by hand exists only in the development build (see app-data.ts).
const LineEditor = import.meta.env.DEV
	? React.lazy(() => import("./LineEditor"))
	: null

const RidgeMapContainer: React.FC = () => {
	return (
		<MountainMap>
			<RidgesPointsContainer />
			<RidgesLinesContainer />
			{LineEditor && (
				<Suspense fallback={null}>
					<LineEditor />
				</Suspense>
			)}
			<MapResize />
			<RouteFit />
			<PointFocus />
			<DataAttribution />
		</MountainMap>
	)
}

export default RidgeMapContainer
