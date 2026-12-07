import "./App.css"
import RidgeMapContainer from "./components/ridge-map/RidgeMapContainer"
import MainPanel from "./components/left-panel/MainPanel"
import LoadingSpinner from "./components/ui/LoadingSpinner"
import { useRouteListFull } from "./hooks/use-rote-visible"
import usePending from "./hooks/use-pending"
import Info from "./components/ridge-map/Info"
import Tooltip from "./components/ui/Tooltip"

function App() {
	const [pending, pendingInfo] = usePending()

	const routeListFull = useRouteListFull()
	const className = `map ${routeListFull ? "hide-map" : ""}`

	const spinnerChildren = pendingInfo ? <Info /> : undefined

	return (
		<main className='body-container'>
			<div className={className}>
				{pending && (
					<div className='centeredSpinner'>
						<LoadingSpinner>{spinnerChildren}</LoadingSpinner>
					</div>
				)}
				<RidgeMapContainer />
			</div>
			<MainPanel />
			<Tooltip />
		</main>
	)
}

export default App
