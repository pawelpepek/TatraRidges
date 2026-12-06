import { useSelector } from "react-redux"
import StoreType from "../../../store/store-types"
import PointsPanel from "../points/PointsPanel"
import NoLocationMarks from "./NoLocationMarks"
import RouteHeader from "../route/RouteHeader"
import RouteAddPanel from "./route-form/RouteAddPanel"
import classes from "./AdminPanel.module.css"
import AdminNavigationPanel from "./AdminNavigationPanel"
import LineEditPanel from "./LineEditPanel"

const AdminPanel: React.FC = () => {
	const partVisible = useSelector(
		(state: StoreType) => state.ui.visibleAdminPart
	)

	return (
		<>
			<RouteHeader
				className={classes.header}
				backVersion='search'
				backText='Wróć do wyszukiwania'
				header='Administracja'
			/>
			<PointsPanel deleteVisible={true} />
			<div className={classes["manage-panel"]}>
				<AdminNavigationPanel />
				{partVisible === "route" && <RouteAddPanel />}
				{partVisible === "noLocation" && <NoLocationMarks />}
				{partVisible === "line" && <LineEditPanel />}
			</div>
		</>
	)
}

export default AdminPanel
