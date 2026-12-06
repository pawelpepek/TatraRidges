import { configureStore } from "@reduxjs/toolkit"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Provider } from "react-redux"
import uiReducer from "../../../store/ui-slice"
import mapReducer from "../../../store/map-slice"
import SearchManagePanel from "./SearchManagePanel"

const setup = () => {
	const store = configureStore({ reducer: { ui: uiReducer, map: mapReducer } })
	render(
		<Provider store={store}>
			<SearchManagePanel />
		</Provider>
	)
	return store
}

afterEach(() => {
	vi.unstubAllEnvs()
})

describe("SearchManagePanel", () => {
	it("opens the help with the „?” button", async () => {
		const store = setup()
		await userEvent.click(screen.getByAltText("Instrukcja"))
		expect(store.getState().ui.visiblePanel).toBe("help")
	})

	it("opens the sign-in in the development build when nobody is signed in", async () => {
		const store = setup()
		await userEvent.click(screen.getByAltText("Logowanie administratora"))
		expect(store.getState().ui.visiblePanel).toBe("login")
	})

	it("has no admin button in the production build", () => {
		vi.stubEnv("DEV", false)
		setup()
		expect(document.querySelector("#button-admin")).toBeNull()
		expect(document.querySelector("#button-help")).not.toBeNull()
	})
})
