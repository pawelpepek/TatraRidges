import { useSelector } from "react-redux"
import StoreType from "../../../store/store-types"
import PointsPanel from "../points/PointsPanel"
import NoLocationMarks from "./NoLocationMarks"
import RouteHeader from "../route/RouteHeader"
import RouteAddPanel from "./route-form/RouteAddPanel"
import classes from "./AdminPanel.module.css"
import AdminNavigationPanel from "./AdminNavigationPanel"
import LineEditPanel from "./LineEditPanel"
import RoundButton from "../../ui/RoundButton"
import logoutIcon from "../../img/user.svg"
import { logout } from "../../../store/user-actions"
import { uiActions } from "../../../store/ui-slice"
import useAppDispatch from "../../../hooks/use-app-dispatch"

const AdminPanel: React.FC = () => {
	const dispatch = useAppDispatch()
	const partVisible = useSelector(
		(state: StoreType) => state.ui.visibleAdminPart
	)

	const logoutHandler = () => {
		dispatch(logout())
		dispatch(uiActions.setPanelVersion("search"))
	}

	return (
		<>
			<RouteHeader
				className={classes.header}
				backVersion='search'
				backText='Wróć do wyszukiwania'
				header='Administracja'>
				<RoundButton
					idButton='button-logout'
					alt='Wyloguj'
					imageSrc={logoutIcon}
					onClick={logoutHandler}
				/>
			</RouteHeader>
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
