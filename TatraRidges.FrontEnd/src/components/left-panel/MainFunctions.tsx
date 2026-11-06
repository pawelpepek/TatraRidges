import { useSelector } from "react-redux"
import React, { Suspense } from "react"
import StoreType from "../../store/store-types"
import classes from "./MainFunctions.module.css"
import RoutePanel from "./route/RoutePanel"
import HelpPanel from "./help/HelpPanel"

// Outside the component: a lazy component created during render suspends again on every render.
// The admin panel and the sign-in form exist only in the development build (see
// supabase-data.ts); the admin panel also brings react-select, which visitors never need.
const AdminPanel = import.meta.env.DEV
	? React.lazy(() => import("./admin/AdminPanel"))
	: null
const AuthForm = import.meta.env.DEV
	? React.lazy(() => import("./authorization/AuthForm"))
	: null
const SearchPanel = React.lazy(() => import("./find/SearchPanel"))
const NavigationPanel = React.lazy(() => import("./NavigationPanel"))

const MainFunctions: React.FC = () => {
	const visiblePanel = useSelector((state: StoreType) => state.ui.visiblePanel)

	return (
		<div className={classes.functions}>
			<Suspense fallback={<p>Wczytywanie…</p>}>
				{!visiblePanel.startsWith("route") && (
					<>
						<header className={classes.header}>
							<h1>Graniówki</h1>
							<p className={classes.subtitle}>Mapa grani Tatr Wysokich</p>
						</header>
						<NavigationPanel className={classes.navigation} />
						{visiblePanel === "admin" && AdminPanel && <AdminPanel />}
						{visiblePanel === "search" && <SearchPanel />}
						{visiblePanel === "login" && AuthForm && <AuthForm />}
						{visiblePanel === "help" && <HelpPanel/>}
					</>
				)}
				{visiblePanel.startsWith("route") && <RoutePanel />}
			</Suspense>
		</div>
	)
}

export default MainFunctions
